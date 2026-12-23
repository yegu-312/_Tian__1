package com.example.fished.agent.service;

import com.example.fished.common.BusinessException;
import com.example.fished.dto.AlertQueryDTO;
import com.example.fished.service.AlertService;
import com.example.fished.service.impl.SmartScheduleService;
import com.example.fished.sim.*;
import com.example.fished.vo.AlertVO;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;

/** 本地简报和模型工具共用同一组业务结果。只回传摘要，不包含账号、地址或监控画面。 */
@Service
@RequiredArgsConstructor
public class PondBriefService {
    private final SmartScheduleService scheduler;
    private final PondManager ponds;
    private final AlertService alerts;
    private final ObjectMapper mapper;

    public ObjectNode inspect(long pondId, String scenario) {
        var plan = scheduler.plan(pondId, scenario); // 内含塘口可见性校验
        var engine = ponds.requireEngine(pondId);
        var state = engine.getSnapshot();
        var strategy = engine.getStrategyParams();
        var forecast = engine.predict(60);
        var min = forecast.stream().mapToDouble(DoPoint::doValue).min()
                .orElseThrow(() -> new BusinessException("暂无可用溶氧预测"));
        var report = mapper.createObjectNode();
        report.put("pondId", pondId);
        report.put("pondName", plan.pondName());
        report.set("twinSnapshot", mapper.valueToTree(state));
        report.set("strategy", mapper.valueToTree(strategy));
        report.put("fixedStateMinDo60min", min);
        report.put("scenario", plan.scenario());
        report.put("consumeFactor", plan.consumeFactor());
        report.put("decision", plan.decision());
        report.put("feasible", plan.feasible());
        report.put("fallback", plan.fallback());
        report.put("selectedGear", plan.selectedGear());
        report.put("ratedPowerKw", plan.powerKw());
        report.put("guardLine", plan.guardLine());
        report.set("baseline24h", mapper.valueToTree(plan.baseline()));
        report.set("smart24h", mapper.valueToTree(plan.smart()));
        report.set("nextStartSample", mapper.valueToTree(plan.slots().stream().filter(AeratorScheduler.Slot::smartOn).findFirst().orElse(null)));
        report.set("backtest", mapper.valueToTree(scheduler.accuracy(pondId).scores()));
        var query = new AlertQueryDTO();
        query.setPondId(pondId);
        query.setPage(1);
        query.setSize(4);
        var recent = alerts.pageQuery(query).getRecords();
        query.setStatus("pending");
        var pending = alerts.pageQuery(query);
        report.put("pendingCount", pending.getTotal());
        addEvents(report, "recent", recent);
        addEvents(report, "pending", pending.getRecords());
        String history = summarizeHistory(engine.getHistory(120), state);
        var latest = recent.isEmpty() ? "暂无历史预警" : eventSummary(recent.get(0));
        String advice = recommendation(state, strategy, min, plan.feasible());
        String result = String.format(Locale.ROOT,
                "%s · %s%s%n%s%n%n溶氧 %.2f mg/L，开机线 %.2f，安全下限 %.2f。增氧机%s，%d 档。水温 %.2f ℃，pH %.2f，氨氮 %.3f mg/L。%n%s%n维持当前开关和档位，未来 60 分钟预计最低 %.2f mg/L。%n%n%s · 24 小时模拟%n基线 %.2f 元，调度 %.2f 元，最低溶氧 %.2f mg/L。%s%n%n待确认 %d 条。最近事件 · %s%n仅供值守参考，未下发控制。",
                plan.pondName(), state.pondTime().withNano(0), state.paused()?"（暂停）":"", advice,
                state.currentDo(), strategy.onThreshold(), strategy.safetyFloor(), state.aeratorOn()?"开启":"关闭",state.speed(),
                state.temperature(), state.ph(), state.ammonia(),history,min,
                scenario.equals("summer")?"高温高密度情景":"当前参数",plan.baseline().cost(),plan.smart().cost(),plan.smart().minDo(),
                plan.decision(),pending.getTotal(),latest);
        report.put("brief", result);
        return report;
    }

    static String recommendation(PondSnapshot s, StrategyParams p, double min, boolean feasible) {
        if (s.paused()) return "孪生时钟已暂停，请先核对现场读数和时间。";
        if (Math.min(s.currentDo(),min) <= p.safetyFloor()) return "存在低氧风险，请立即核对探头和增氧机出水，优先保氧。";
        if (!feasible) return "当前推演未找到安全可行方案，需人工复核增氧能力。";
        if (Math.min(s.currentDo(),min) < p.onThreshold()) return "已触及或预计触及开机线，请核对自动模式及设备状态。";
        if (AmmoniaGuard.isHigh(s.ammonia()) || PhGuard.isHigh(s.ph()) || PhGuard.isLow(s.ph())) return "辅助水质有异常，先复测并核对水源与投喂记录。";
        return "短时预测未跌破开机线，按计划巡塘并核对待确认事件。";
    }

    static String summarizeHistory(List<DoPoint> points, PondSnapshot state) {
        if (points.size()<2) return "采样不足，暂不判断走势。";
        var first = points.get(0);
        var last = points.get(points.size()-1);
        LocalDateTime start = SimAssembler.absoluteTime(state, first);
        LocalDateTime end = SimAssembler.absoluteTime(state, last);
        return String.format(Locale.ROOT,"%s 至 %s 共 %d 点，溶氧净变化 %+.2f mg/L。",start.withNano(0),end.withNano(0),points.size(),last.doValue()-first.doValue());
    }

    private static String eventSummary(AlertVO a) {
        return a.getPondTime()+" "+a.getAlertTypeDesc()+"（"+a.getStatusDesc()+"）"+
                (a.getRecoverySeconds()==null ? "" : "，恢复用时 "+a.getRecoverySeconds()+" 秒")+
                (a.getAlertType().contains("camera") ? "，请人工核实画面" : "");
    }

    private static void addEvents(ObjectNode report,String field,List<AlertVO> events) {
        var array = report.putArray(field);
        for (var event : events) array.addObject().put("id",event.getId()).put("summary",eventSummary(event))
                .put("trigger",event.getTriggerValue()).put("recovered",event.getRecoveredValue())
                .put("handled",event.getHandledAt()!=null);
    }
}
