package com.example.fished.sim;

import com.example.fished.common.BusinessException;
import com.example.fished.common.enums.AlertTypeEnum;
import com.example.fished.sim.event.AlertRaisedEvent;
import com.example.fished.sim.event.AlertRecoveredEvent;
import com.example.fished.sim.event.SimEvent;
import lombok.extern.slf4j.Slf4j;
import com.example.fished.sim.event.AeratorStateChangedEvent;
import java.util.ArrayList;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Random;
import java.util.concurrent.locks.ReentrantLock;

@Slf4j
public class SimulationEngine {
    private static final int BUFFER_CAPACITY = 2000;
    public static final double INITIAL_DO=6.0;
    public static final int MAX_GEAR = 4;
    private static final double NOISE_SCALE=0.02;

    private final long pondId;
    private final ReentrantLock lock=new ReentrantLock();
    private final PondState state;
    private final DoRingBuffer history=new DoRingBuffer(BUFFER_CAPACITY);
    private volatile PondSnapshot snapshot;
    // 回填点和新采样的分钟偏移可能同为 0，按对象区分。
    private volatile DoPoint persistedThrough;
    private final AeratorDecider decider=new AeratorDecider();
    private final Random random=new Random();

    private volatile SimParams simParams;
    private volatile StrategyParams strategyParams;
    private volatile int stepSeconds;
    private volatile int sampleIntervalSec;

    public SimulationEngine(long pondId, SimParams simParams, StrategyParams strategyParams,
                            int stepSeconds, int sampleIntervalSec,
                            LocalDateTime startTime,double initialDo) {
        this.pondId = pondId;
        this.simParams=simParams;
        this.strategyParams=strategyParams;
        this.stepSeconds=stepSeconds;
        this.sampleIntervalSec=sampleIntervalSec;
        this.state=new PondState(
                startTime,
                initialDo,
                Physics.waterTemperature(startTime,simParams));
        this.snapshot=buildSnapshot();
    }
    public List<SimEvent> tick() {
        lock.lock();
        try {
            if (state.isPaused()) {
                return List.of();
            }
            List<SimEvent> events = new ArrayList<>(8);
            events.addAll(advance());
            events.addAll(checkAlerts());
            sample();
            snapshot = buildSnapshot();
            return events;
        } finally {
            lock.unlock();
        }
    }
    private  List<SimEvent> advance() {
        // 时间按固定步长推进（不再受档位影响），档位只决定增氧机的功率
        long advanceSeconds = stepSeconds;
        state.advance(state.getPondTime().plusSeconds(advanceSeconds), advanceSeconds);

        double temperature = Physics.waterTemperature(state.getPondTime(), simParams);
        double light = Physics.daylightFactor(state.getPondTime());

        double dtHours = advanceSeconds / 3600.0;
        // 秒级步长按时间平方根缩放，避免随机漂移被放大。
        double noiseScale = Math.sqrt(Math.min(1, advanceSeconds / 60.0));
        double noise = random.nextGaussian() * NOISE_SCALE * noiseScale;
        double nextDo = Physics.nextDo(
                state.getDoValue(), temperature,
                light,
                state.isAeratorOn(), state.getSpeed(), simParams,
                dtHours, noise);

        state.setTemperature(temperature);
        state.setDoValue(nextDo);

        double phNoise = random.nextGaussian() * 0.001 * noiseScale;
        state.setPhValue(Physics.nextPh(state.getPhValue(),
                Physics.naturalPh(state.getPondTime()), dtHours, phNoise));

        // 氨氮：辅助水质指标，只影响展示与建议，不参与增氧决策
        double ammoniaNoise = random.nextGaussian() * 0.002 * noiseScale;
        state.setAmmonia(Physics.nextAmmonia(state.getAmmonia(), temperature, nextDo,
                dtHours, ammoniaNoise));

        Double predictedMin=null;
        int predictMinutes= strategyParams.predictMinutes();
        if(predictMinutes>0){
            PondSnapshot current = buildSnapshot();
            predictedMin=DoPredictor.predictMin(current.currentDo(),current.pondTime(),
                    current.aeratorOn(),current.speed(),simParams,predictMinutes);
        }
        List<SimEvent> events = new ArrayList<>(1);
        Decision decision = decider.decide(buildSnapshot(), strategyParams, predictedMin);
        if (decision.shouldLog()) {
            state.setAeratorOn(decision.on());
            events.add(AeratorStateChangedEvent.auto(
                    pondId,
                    state.getPondTime(),
                    decision.on(),
                    decision.reason(),
                    state.getDoValue()));
        }
        return events;
    }

    private List<SimEvent> checkAlerts() {
    List<SimEvent> events = new ArrayList<>(4);
    LocalDateTime now = state.getPondTime();
    double doValue = state.getDoValue();
    double temperature = state.getTemperature();

    boolean safetyLow = doValue <strategyParams.safetyFloor();
    if (safetyLow && !state.isSafetyAlertActive())
    {
        state.setSafetyAlertActive(true);
        events.add(AlertRaisedEvent.safetyFloor(pondId, now, doValue, strategyParams.safetyFloor()));
    } else if (!safetyLow && state.isSafetyAlertActive()) {

        state.setSafetyAlertActive(false);
        events.add(new AlertRecoveredEvent(pondId, now, AlertTypeEnum.DO_SAFETY_FLOOR, doValue));
    }

    boolean thresholdLow = doValue < strategyParams.onThreshold();
    if (thresholdLow && !state.isThresholdAlertActive()) {
        state.setThresholdAlertActive(true);

        events.add(AlertRaisedEvent.onThreshold(pondId, now, doValue, strategyParams.onThreshold()));
    } else if (!thresholdLow &&
            state.isThresholdAlertActive()) {
        state.setThresholdAlertActive(false);
        events.add(new AlertRecoveredEvent(pondId, now,
                AlertTypeEnum.DO_ON_THRESHOLD, doValue));
    }

    /*
     * 水温只做辅助检测：不改变增氧机决策，只在越出适宜区间时产生告警。
     * 使用回差避免温度在阈值附近抖动时反复产生告警。
     */
    if (TemperatureGuard.isHigh(temperature) && !state.isTemperatureHighAlertActive()) {
        state.setTemperatureHighAlertActive(true);
        events.add(AlertRaisedEvent.temperatureHigh(pondId, now, temperature));
    } else if (state.isTemperatureHighAlertActive()
            && TemperatureGuard.highRecovered(temperature)) {
        state.setTemperatureHighAlertActive(false);
        events.add(new AlertRecoveredEvent(pondId, now,
                AlertTypeEnum.TEMPERATURE_HIGH, temperature));
    }

    if (TemperatureGuard.isLow(temperature) && !state.isTemperatureLowAlertActive()) {
        state.setTemperatureLowAlertActive(true);
        events.add(AlertRaisedEvent.temperatureLow(pondId, now, temperature));
    } else if (state.isTemperatureLowAlertActive()
            && TemperatureGuard.lowRecovered(temperature)) {
        state.setTemperatureLowAlertActive(false);
        events.add(new AlertRecoveredEvent(pondId, now,
                AlertTypeEnum.TEMPERATURE_LOW, temperature));
    }

    /* pH 与氨氮：辅助指标，只告警不决策。越界后建议换水（见 /api/pond/water-exchange） */
    double phValue = state.getPhValue();
    if (PhGuard.isHigh(phValue) && !state.isPhHighAlertActive()) {
        state.setPhHighAlertActive(true);
        events.add(AlertRaisedEvent.phHigh(pondId, now, phValue));
    } else if (state.isPhHighAlertActive() && PhGuard.highRecovered(phValue)) {
        state.setPhHighAlertActive(false);
        events.add(new AlertRecoveredEvent(pondId, now, AlertTypeEnum.PH_TOO_HIGH, phValue));
    }

    if (PhGuard.isLow(phValue) && !state.isPhLowAlertActive()) {
        state.setPhLowAlertActive(true);
        events.add(AlertRaisedEvent.phLow(pondId, now, phValue));
    } else if (state.isPhLowAlertActive() && PhGuard.lowRecovered(phValue)) {
        state.setPhLowAlertActive(false);
        events.add(new AlertRecoveredEvent(pondId, now, AlertTypeEnum.PH_TOO_LOW, phValue));
    }

    double ammoniaValue = state.getAmmonia();
    if (AmmoniaGuard.isHigh(ammoniaValue) && !state.isAmmoniaAlertActive()) {
        state.setAmmoniaAlertActive(true);
        events.add(AlertRaisedEvent.ammoniaHigh(pondId, now, ammoniaValue));
    } else if (state.isAmmoniaAlertActive() && AmmoniaGuard.recovered(ammoniaValue)) {
        state.setAmmoniaAlertActive(false);
        events.add(new AlertRecoveredEvent(pondId, now, AlertTypeEnum.AMMONIA_HIGH, ammoniaValue));
    }

    return events;
}
    private void sample(){
        int intervalMinutes=Math.max(1,sampleIntervalSec/60);
        history.sampleIfDue(
                new DoPoint(
                        state.getElapsedMinutes(),round2(state.getDoValue()),
                        round2(state.getTemperature()),state.isAeratorOn(),
                        round2(state.getPhValue()), round3(state.getAmmonia()),
                        state.getPondTime()),
                        intervalMinutes);
    }

    private PondSnapshot buildSnapshot(){
        return new PondSnapshot(
                state.getPondTime(),round2(state.getDoValue()),
                round2(state.getTemperature()),state.isAeratorOn(),
                state.isPaused(),state.getSpeed(),state.getElapsedMinutes(),
                round2(state.getPhValue()), round3(state.getAmmonia()));
    }
    public long getPondId() {
        return pondId;
    }

    //获得当前对象最新状态
    public PondSnapshot getSnapshot(){
        return snapshot;
    }
    //历史数据
    public List<DoPoint> getHistory(int limit){
        lock.lock();
        try{
            return history.latest(limit);
        }finally {
            lock.unlock();
        }
    }
    /** 启动时从数据库回填历史采样点到内存，让实时趋势图立即有曲线 */
    public void preloadHistory(List<DoPoint> points){
        lock.lock();
        try{
            history.preload(points);
            // 接着历史最后一个点继续跑：否则重启后溶氧会跳回初始值 6.0，曲线上出现断崖
            if(!points.isEmpty()){
                DoPoint last=points.get(points.size()-1);
                persistedThrough = last;
                state.setDoValue(last.doValue());
                state.setTemperature(last.temperature());
                state.setPhValue(last.ph());
                state.setAmmonia(last.ammonia());
                state.setAeratorOn(last.aeratorOn());
                snapshot=buildSnapshot();
            }
        }finally{
            lock.unlock();
        }
    }

    List<DoPoint> unpersistedSamples() {
        lock.lock();
        try {
            return history.after(persistedThrough);
        } finally {
            lock.unlock();
        }
    }

    void markPersisted(DoPoint last) {
        persistedThrough = last;
    }

    public int getHistorySize() {
        lock.lock();
        try {
            return history.size();
        } finally {
            lock.unlock();
        }
    }

    public List<DoPoint> getAllHistory(){
        lock.lock();
        try{
            return history.latest(history.size());
        }finally {
            lock.unlock();
        }
    }
    //未来预测
    public List<DoPoint> predict(int minutesAhead) {
        PondSnapshot current = snapshot;
        return DoPredictor.predict(
                current.currentDo(), current.pondTime(), current.elapsedMinutes(),
                current.aeratorOn(), current.speed(), simParams, minutesAhead);
    }
    //返回增氧策略的配置参数
    public StrategyParams getStrategyParams() {
        return strategyParams;
    }

    //安全地把采集引擎暂停，并返回暂停那一刻的快照
    public PondSnapshot pause(){
        lock.lock();
        try {
            state.setPaused(true);//状态设为暂停
            snapshot = buildSnapshot();
            return snapshot;
        } finally {
            lock.unlock();
        }
    }

    public PondSnapshot resume() {
        lock.lock();
        try {
            state.setPaused(false);
            snapshot = buildSnapshot();// 重新生成一份快照发布出去
            return snapshot;
        } finally {
            lock.unlock();
        }
    }

    // 设置增氧机功率档位（1-4 档，档位越高产氧越强、耗电越大）
    public PondSnapshot setSpeed(int speed) {
        if (speed < 1 || speed > MAX_GEAR) {
            throw new BusinessException("增氧档位必须在 1~" + MAX_GEAR + " 之间");
        }
        lock.lock();
        try {
            state.setSpeed(speed);
            snapshot = buildSnapshot();
            return snapshot;
        } finally {
            lock.unlock();
        }
    }
    //调整时间变为指定
    public PondSnapshot setPondTime(LocalDateTime pondTime) {
        lock.lock();
        try {
            state.setPondTime(pondTime);
            state.setTemperature(Physics.waterTemperature(pondTime, simParams));
            state.setPhValue(Physics.naturalPh(pondTime));
            // 故意不动 elapsedMinutes
            snapshot = buildSnapshot();
            return snapshot;
        } finally {
            lock.unlock();
        }
    }
    /**
     * 换水：按比例用外源水稀释当前水体，pH 向水源值靠拢，溶氧向水源值靠拢。
     * 只改变当前状态，不改变水温模型和增氧策略。
     */
    /** 预览换水效果：只计算不改状态，供前端"先看结果再确认" */
    public WaterActionResult previewExchange(double ratio) {
        double safeRatio = Math.max(0.05, Math.min(0.50, ratio));
        lock.lock();
        try {
            PondSnapshot before = buildSnapshot();
            PondSnapshot after = new PondSnapshot(
                    before.pondTime(),
                    Physics.exchangeDo(before.currentDo(), safeRatio, before.temperature()),
                    before.temperature(),
                    before.aeratorOn(),
                    before.paused(),
                    before.speed(),
                    before.elapsedMinutes(),
                    Physics.exchangePh(before.ph(), safeRatio),
                    Physics.exchangeAmmonia(before.ammonia(), safeRatio));
            return new WaterActionResult(before, after);
        } finally {
            lock.unlock();
        }
    }

    public WaterActionResult exchangeWater(double ratio) {
        double safeRatio = Math.max(0.05, Math.min(0.50, ratio));
        lock.lock();
        try {
            PondSnapshot before = buildSnapshot();
            state.setDoValue(clamp(Physics.exchangeDo(state.getDoValue(), safeRatio,
                    state.getTemperature()), 0, 20));
            state.setPhValue(Physics.exchangePh(state.getPhValue(), safeRatio));
            // 换水同样稀释氨氮：氨氮来自残饵与排泄，换水是最直接的降氨手段
            state.setAmmonia(Physics.exchangeAmmonia(state.getAmmonia(), safeRatio));
            snapshot = buildSnapshot();
            return new WaterActionResult(before, snapshot);
        } finally {
            lock.unlock();
        }
    }

    /**
     * 调水：投放调水剂，把 pH 拉向目标值，并对溶氧做一次轻微改善。
     */
    public WaterActionResult adjustWater(double targetPh, int strength) {
        int safeStrength = Math.max(1, Math.min(3, strength));
        lock.lock();
        try {
            PondSnapshot before = buildSnapshot();
            state.setPhValue(Physics.adjustPh(state.getPhValue(), targetPh, safeStrength));
            double saturation = Physics.saturationDo(state.getTemperature());
            if (state.getDoValue() < saturation) {
                state.setDoValue(Math.min(saturation, state.getDoValue() + 0.10 * safeStrength));
            }
            snapshot = buildSnapshot();
            return new WaterActionResult(before, snapshot);
        } finally {
            lock.unlock();
        }
    }

    /** 换水/调水前后的快照，供 Agent 返回给模型和写入审计日志。 */
    public record WaterActionResult(PondSnapshot before, PondSnapshot after) {
    }

    private static double clamp(double value, double min, double max) {
        return Math.max(min, Math.min(max, value));
    }

    //重置时间和参数
    public PondSnapshot reset() {
        lock.lock();
        try {
            LocalDateTime startTime = LocalDate.now().atStartOfDay();
            state.reset(startTime, INITIAL_DO, Physics.waterTemperature(startTime, simParams));
            history.clear();
            persistedThrough = null;
            snapshot = buildSnapshot();
            return snapshot;
        } finally {
            lock.unlock();
        }
    }

    public void updateConfig(SimParams simParams, StrategyParams strategyParams,
                             int stepSeconds, int sampleIntervalSec) {
        lock.lock();
        try {
            this.simParams = simParams;
            this.strategyParams = strategyParams;
            this.stepSeconds = stepSeconds;
            this.sampleIntervalSec =
                    sampleIntervalSec;
            state.setTemperature(Physics.waterTemperature(state.getPondTime(), simParams));
            snapshot = buildSnapshot();
        } finally {
            lock.unlock();
        }
    }

    private static double round2(double value) {
        return Math.round(value*100.0)/100.0;
    }

    private static double round3(double value) {
        return Math.round(value*1000.0)/1000.0;
    }

}
