package com.example.fished.sim;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.example.fished.common.BusinessException;
import com.example.fished.entity.AeratorLog;
import com.example.fished.entity.AeratorStrategy;
import com.example.fished.entity.Alert;
import com.example.fished.entity.DoSample;
import com.example.fished.entity.PondConfig;
import com.example.fished.entity.SimSetting;
import com.example.fished.mapper.AeratorLogMapper;
import com.example.fished.mapper.AeratorStrategyMapper;
import com.example.fished.mapper.AlertMapper;
import com.example.fished.mapper.DoSampleMapper;
import com.example.fished.mapper.ElectricitySettingVersionMapper;
import com.example.fished.mapper.PondConfigMapper;
import com.example.fished.mapper.SimSettingMapper;
import com.example.fished.sim.event.SimEvent;
import com.example.fished.vo.PondVO;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.BeanUtils;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 多鱼塘运行中心：
 * - 启动时按 pond_config 的每一行创建一套独立采集引擎；
 * - 每秒推进全部鱼塘；
 * - 新增鱼塘时同步创建策略、系统设置与采集引擎。
 */
@Slf4j
@Component
public class PondManager {

    private final PondConfigMapper pondConfigMapper;
    private final AeratorStrategyMapper strategyMapper;
    private final SimSettingMapper settingMapper;
    private final AlertMapper alertMapper;
    private final AeratorLogMapper aeratorLogMapper;
    private final DoSampleMapper doSampleMapper;
    private final ElectricitySettingVersionMapper electricitySettingVersionMapper;

    private final Map<Long, SimulationEngine> engines = new ConcurrentHashMap<>();
    private final Map<Long, String> pondNames = new ConcurrentHashMap<>();

    public PondManager(PondConfigMapper pondConfigMapper,
                       AeratorStrategyMapper strategyMapper,
                       SimSettingMapper settingMapper,
                       AlertMapper alertMapper,
                       AeratorLogMapper aeratorLogMapper,
                       DoSampleMapper doSampleMapper,
                       ElectricitySettingVersionMapper electricitySettingVersionMapper) {
        this.pondConfigMapper = pondConfigMapper;
        this.strategyMapper = strategyMapper;
        this.settingMapper = settingMapper;
        this.alertMapper = alertMapper;
        this.aeratorLogMapper = aeratorLogMapper;
        this.doSampleMapper = doSampleMapper;
        this.electricitySettingVersionMapper = electricitySettingVersionMapper;
    }

    @PostConstruct
    public synchronized void initialize() {
        List<PondConfig> configs = listConfigs();
        if (configs.isEmpty()) {
            PondConfig config = new PondConfig();
            config.setPondName("一号塘");
            pondConfigMapper.insert(config);
            config = pondConfigMapper.selectById(config.getId());
            configs = List.of(config);
            log.info("pond_config 为空，已自动创建默认鱼塘 #{}", config.getId());
        }

        for (PondConfig config : configs) {
            // 待审 / 已弃置的塘口不启动采集
            if (config.getLifecycle() != null && !"active".equals(config.getLifecycle())) {
                log.info("鱼塘 #{} 当前状态为 {}，跳过引擎启动", config.getId(), config.getLifecycle());
                continue;
            }
            try {
                register(config);
            } catch (Exception e) {
                log.error("鱼塘 #{} 初始化失败（已跳过，其他鱼塘继续运行）", config.getId(), e);
            }
        }
        log.info("多鱼塘初始化完成：共 {} 个鱼塘 {}", engines.size(), pondIds());
    }

    /** 按 pond_config 主键顺序返回鱼塘 ID。 */
    public List<Long> pondIds() {
        List<Long> ids = new ArrayList<>(engines.keySet());
        ids.sort(Comparator.naturalOrder());
        return ids;
    }

    public int count() {
        return engines.size();
    }

    public String nameOf(Long pondId) {
        String name = pondNames.get(pondId);
        return name == null ? "鱼塘#" + pondId : name;
    }

    public SimulationEngine requireEngine(Long pondId) {
        SimulationEngine engine = pondId == null ? null : engines.get(pondId);
        if (engine == null) {
            throw new BusinessException("鱼塘不存在或尚未初始化：#" + pondId);
        }
        return engine;
    }

    public PondConfig requireConfig(Long pondId) {
        PondConfig config = pondId == null ? null : pondConfigMapper.selectById(pondId);
        if (config == null) {
            throw new BusinessException("鱼塘配置不存在：#" + pondId);
        }
        return config;
    }

    /** 推进所有鱼塘，并汇总各鱼塘产生的事件。 */
    public List<SimEvent> tickAll() {
        List<SimEvent> events = new ArrayList<>();
        for (Long pondId : pondIds()) {
            SimulationEngine engine = engines.get(pondId);
            if (engine == null) continue;
            try {
                events.addAll(engine.tick());
            } catch (Exception e) {
                log.error("鱼塘 #{} 采集 tick 异常（已捕获，定时器继续运行）", pondId, e);
            }
        }
        return events;
    }

    public List<PondVO> listPonds() {
        return listConfigs().stream()
                .map(config -> {
                    SimulationEngine engine = engines.get(config.getId());
                    return PondVO.from(config, engine == null ? null : engine.getSnapshot());
                })
                .toList();
    }

    /**
     * 新增一个鱼塘。水体参数复制自当前第一个鱼塘，策略与系统设置使用数据库默认值。
     * 新鱼塘从今天 00:00、初始溶氧 6.00 mg/L 开始独立运行。
     */
    @Transactional
    public synchronized PondVO createPond(String pondName) {
        String name = pondName == null ? "" : pondName.trim();
        if (name.isEmpty()) {
            throw new BusinessException("鱼塘名称不能为空");
        }
        if (name.length() > 64) {
            throw new BusinessException("鱼塘名称最多 64 个字符");
        }
        Long sameName = pondConfigMapper.selectCount(
                new LambdaQueryWrapper<PondConfig>().eq(PondConfig::getPondName, name));
        if (sameName != null && sameName > 0) {
            throw new BusinessException("鱼塘名称已存在：" + name);
        }

        List<PondConfig> configs = listConfigs();
        PondConfig config = new PondConfig();
        if (!configs.isEmpty()) {
            BeanUtils.copyProperties(configs.get(0), config,
                    "id", "createTime", "updateTime", "isDelete");
        }
        config.setPondName(name);
        // 塘口档案属于这口塘自己，不能从别的塘复制过来
        config.setAddressRegion(null);
        config.setAddressDetail(null);
        config.setAreaMu(null);
        config.setAvgDepth(null);
        config.setCultureMode(null);
        config.setWaterSource(null);
        config.setManager(null);
        config.setSpecies(null);
        config.setFrySource(null);
        config.setFryCount(null);
        config.setStockingDate(null);
        config.setStatus("在养");
        pondConfigMapper.insert(config);

        Long pondId = config.getId();
        AeratorStrategy strategy = new AeratorStrategy();
        strategy.setPondId(pondId);
        strategyMapper.insert(strategy);

        SimSetting setting = new SimSetting();
        setting.setPondId(pondId);
        settingMapper.insert(setting);

        register(pondConfigMapper.selectById(pondId));
        log.info("新增鱼塘 #{}（{}），已创建独立策略、系统设置与采集引擎", pondId, name);
        return PondVO.from(pondConfigMapper.selectById(pondId), requireEngine(pondId).getSnapshot());
    }

    /**
     * 删除一个鱼塘及其策略、设置、告警、采样与增氧日志。
     * 至少保留一个鱼塘；操作日志不删除，保留审计记录。
     */
    @Transactional
    public synchronized void deletePond(Long pondId) {
        if (pondId == null) {
            throw new BusinessException("鱼塘编号不能为空");
        }
        PondConfig config = pondConfigMapper.selectById(pondId);
        if (config == null) {
            throw new BusinessException("鱼塘不存在：#" + pondId);
        }
        if (listConfigs().size() <= 1) {
            throw new BusinessException("至少保留一个鱼塘，当前鱼塘无法删除");
        }
        if (engines.containsKey(pondId) && engines.size() <= 1) {
            throw new BusinessException("至少保留一个运行中的鱼塘，当前鱼塘无法删除");
        }

        String name = config.getPondName();
        alertMapper.delete(new LambdaQueryWrapper<Alert>().eq(Alert::getPondId, pondId));
        electricitySettingVersionMapper.delete(new LambdaQueryWrapper<com.example.fished.entity.ElectricitySettingVersion>()
                .eq(com.example.fished.entity.ElectricitySettingVersion::getPondId, pondId));
        aeratorLogMapper.delete(new LambdaQueryWrapper<AeratorLog>().eq(AeratorLog::getPondId, pondId));
        doSampleMapper.delete(new LambdaQueryWrapper<DoSample>().eq(DoSample::getPondId, pondId));
        strategyMapper.delete(new LambdaQueryWrapper<AeratorStrategy>().eq(AeratorStrategy::getPondId, pondId));
        settingMapper.delete(new LambdaQueryWrapper<SimSetting>().eq(SimSetting::getPondId, pondId));
        pondConfigMapper.deleteById(pondId);

        engines.remove(pondId);
        pondNames.remove(pondId);
        log.info("已删除鱼塘 #{}（{}）及其策略、设置、告警、采样与增氧日志", pondId, name);
    }

    /**
     * 插入一条塘口记录（建塘申请用）：只落库与建默认策略/设置，不启动引擎。
     * 审批通过后由 activate() 启动。
     */
    @Transactional
    public synchronized PondConfig insertDraft(PondConfig config) {
        config.setLifecycle("draft");
        if (config.getStatus() == null || config.getStatus().isBlank()) {
            config.setStatus("在养");
        }
        pondConfigMapper.insert(config);

        AeratorStrategy strategy = new AeratorStrategy();
        strategy.setPondId(config.getId());
        strategyMapper.insert(strategy);

        SimSetting setting = new SimSetting();
        setting.setPondId(config.getId());
        settingMapper.insert(setting);

        log.info("塘口 #{}（{}）已创建为草稿，等待审批", config.getId(), config.getPondName());
        return pondConfigMapper.selectById(config.getId());
    }

    /** 审批通过：塘口进入在养状态并启动引擎 */
    @Transactional
    public synchronized void activate(Long pondId) {
        PondConfig config = requireConfig(pondId);
        config.setLifecycle("active");
        config.setStatus("在养");
        pondConfigMapper.updateById(config);
        if (!engines.containsKey(pondId)) {
            register(pondConfigMapper.selectById(pondId));
        }
        log.info("塘口 #{}（{}）审批通过，引擎已启动", pondId, config.getPondName());
    }

    /** 弃置通过：停掉引擎，塘口不再参与运行 */
    @Transactional
    public synchronized void deactivate(Long pondId) {
        PondConfig config = requireConfig(pondId);
        config.setLifecycle("closed");
        config.setStatus("停养");
        pondConfigMapper.updateById(config);
        engines.remove(pondId);
        pondNames.remove(pondId);
        log.info("塘口 #{}（{}）已弃置，引擎已停止", pondId, config.getPondName());
    }

    /** 只改状态，不动引擎（驳回建塘、驳回弃置时用） */
    @Transactional
    public synchronized void setLifecycle(Long pondId, String lifecycle) {
        PondConfig config = requireConfig(pondId);
        config.setLifecycle(lifecycle);
        pondConfigMapper.updateById(config);
    }

    private void register(PondConfig config) {
        Long pondId = config.getId();
        AeratorStrategy strategy = findStrategy(pondId);
        if (strategy == null) {
            strategy = new AeratorStrategy();
            strategy.setPondId(pondId);
            strategyMapper.insert(strategy);
            strategy = findStrategy(pondId);
            log.info("鱼塘 #{} 缺少增氧策略，已创建默认策略", pondId);
        }

        SimSetting setting = findSetting(pondId);
        if (setting == null) {
            setting = new SimSetting();
            setting.setPondId(pondId);
            settingMapper.insert(setting);
            setting = findSetting(pondId);
            log.info("鱼塘 #{} 缺少系统设置，已创建默认设置", pondId);
        }

        engines.put(pondId, buildEngine(config, strategy, setting));
        pondNames.put(pondId, config.getPondName());
    }

    private SimulationEngine buildEngine(PondConfig config, AeratorStrategy strategy, SimSetting setting) {
        SimParams simParams = SimAssembler.toSimParams(config);

        StrategyParams strategyParams;
        try {
            strategyParams = SimAssembler.toStrategyParams(strategy, setting);
        } catch (BusinessException e) {
            log.warn("鱼塘 #{} 的增氧策略不合法（{}），先退回默认策略", config.getId(), e.getMessage());
            strategyParams = StrategyParams.defaults();
        }

        int stepSeconds = setting == null || setting.getStepSeconds() == null
                ? 1 : setting.getStepSeconds();
        int sampleIntervalSec = setting == null || setting.getSampleIntervalSec() == null
                ? 60 : setting.getSampleIntervalSec();
        // 真实监控：鱼塘时间与现实时间一致，从当前时刻开始推进
        LocalDateTime startTime = LocalDateTime.now();

        log.info("鱼塘 #{}「{}」引擎初始化：起始={}，步长={}秒，采样={}秒",
                config.getId(), config.getPondName(), startTime, stepSeconds, sampleIntervalSec);
        SimulationEngine engine = new SimulationEngine(config.getId(), simParams, strategyParams,
                stepSeconds, sampleIntervalSec, startTime, SimulationEngine.INITIAL_DO);
        preloadHistory(config.getId(), engine, startTime);
        return engine;
    }

    /** 启动时把数据库里最近的采样点回填到内存，让实时趋势图立即有历史曲线 */
    private void preloadHistory(Long pondId, SimulationEngine engine, LocalDateTime startTime) {
        try {
            List<DoSample> rows = doSampleMapper.selectList(new LambdaQueryWrapper<DoSample>()
                    .eq(DoSample::getPondId, pondId)
                    .orderByDesc(DoSample::getPondTime)
                    .orderByDesc(DoSample::getId)
                    .last("LIMIT 2000"));
            if (rows.isEmpty()) {
                return;
            }
            // 时间从旧到新排列
            java.util.Collections.reverse(rows);
            /*
             * 历史库里可能残留上次高倍速仿真产生的未来采样点。
             * 如果直接把未来时间算成 minuteOffset，实时图和预测会相差数天。
             * 这里只对整段历史做平移，让最后一个采样点落在引擎启动时刻，
             * 保留曲线形状，同时确保所有点都落在当前时间之前。
             */
            LocalDateTime lastSampleTime = rows.get(rows.size() - 1).getPondTime();
            long shiftMinutes = lastSampleTime.isAfter(startTime)
                    ? java.time.Duration.between(lastSampleTime, startTime).toMinutes()
                    : 0;
            List<DoPoint> points = new java.util.ArrayList<>(rows.size());
            for (DoSample row : rows) {
                LocalDateTime pointTime = row.getPondTime().plusMinutes(shiftMinutes);
                long minuteOffset = java.time.Duration
                        .between(startTime, pointTime).toMinutes();
                points.add(new DoPoint(minuteOffset,
                        row.getDoValue() == null ? 0 : row.getDoValue().doubleValue(),
                        row.getTemperature() == null ? 0 : row.getTemperature().doubleValue(),
                        Boolean.TRUE.equals(row.getAeratorOn()),
                        row.getPhValue() == null ? Physics.DEFAULT_PH : row.getPhValue().doubleValue(),
                        row.getAmmonia() == null ? Physics.DEFAULT_AMMONIA : row.getAmmonia().doubleValue(),
                        pointTime));
            }
            engine.preloadHistory(points);
            log.info("鱼塘 #{} 回填历史 {} 条（{} ~ {}）", pondId, points.size(),
                    rows.get(0).getPondTime(), rows.get(rows.size() - 1).getPondTime());
        } catch (Exception e) {
            log.warn("鱼塘 #{} 回填历史失败（已忽略，实时趋势图从当前重新积累）：{}", pondId, e.getMessage());
        }
    }

    private List<PondConfig> listConfigs() {
        return pondConfigMapper.selectList(
                new LambdaQueryWrapper<PondConfig>().orderByAsc(PondConfig::getId));
    }

    private AeratorStrategy findStrategy(Long pondId) {
        return strategyMapper.selectOne(new LambdaQueryWrapper<AeratorStrategy>()
                .eq(AeratorStrategy::getPondId, pondId)
                .orderByAsc(AeratorStrategy::getId)
                .last("LIMIT 1"));
    }

    private SimSetting findSetting(Long pondId) {
        return settingMapper.selectOne(new LambdaQueryWrapper<SimSetting>()
                .eq(SimSetting::getPondId, pondId)
                .orderByAsc(SimSetting::getId)
                .last("LIMIT 1"));
    }
}
