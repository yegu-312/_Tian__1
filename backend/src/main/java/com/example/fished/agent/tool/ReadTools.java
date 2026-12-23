package com.example.fished.agent.tool;

import com.example.fished.agent.llm.LlmModels;
import com.example.fished.service.PondAccessService;
import com.example.fished.agent.service.PondBriefService;
import com.example.fished.common.BusinessException;
import com.example.fished.common.PageResult;
import com.example.fished.dto.AeratorLogQueryDTO;
import com.example.fished.dto.AlertQueryDTO;
import com.example.fished.dto.HistoryQueryDTO;
import com.example.fished.service.AeratorLogService;
import com.example.fished.service.AeratorStrategyService;
import com.example.fished.service.AlertService;
import com.example.fished.service.ElectricityPriceService;
import com.example.fished.service.HistoryService;
import com.example.fished.service.PondConfigService;
import com.example.fished.service.SimSettingService;
import com.example.fished.sim.AmmoniaGuard;
import com.example.fished.sim.DoPoint;
import com.example.fished.sim.PhGuard;
import com.example.fished.sim.PondManager;
import com.example.fished.sim.PondSnapshot;
import com.example.fished.sim.SimulationEngine;
import com.example.fished.sim.StrategyParams;
import com.example.fished.sim.TemperatureGuard;
import com.example.fished.vo.AeratorLogVO;
import com.example.fished.vo.AlertVO;
import com.example.fished.vo.ElectricityVO;
import com.example.fished.vo.HistorySeriesVO;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.stereotype.Component;

import java.time.DateTimeException;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 只读工具：只能查数据，不能改状态。
 */
@Component
public class ReadTools {

    private static final DateTimeFormatter TIME_FORMAT = DateTimeFormatter.ofPattern("HH:mm:ss");

    private final PondManager pondManager;
    private final AlertService alertService;
    private final AeratorLogService aeratorLogService;
    private final AeratorStrategyService aeratorStrategyService;
    private final SimSettingService simSettingService;
    private final PondConfigService pondConfigService;
    private final ElectricityPriceService electricityPriceService;
    private final HistoryService historyService;
    private final ObjectMapper mapper;
    private final PondAccessService access;
    private final PondBriefService briefs;

    public ReadTools(PondManager pondManager,
                     AlertService alertService,
                     AeratorLogService aeratorLogService,
                     AeratorStrategyService aeratorStrategyService,
                     SimSettingService simSettingService,
                     PondConfigService pondConfigService,
                     ElectricityPriceService electricityPriceService,
                     HistoryService historyService,
                     PondAccessService access, PondBriefService briefs, ObjectMapper mapper) {
        this.access = access;
        this.briefs = briefs;
        this.pondManager = pondManager;
        this.alertService = alertService;
        this.aeratorLogService = aeratorLogService;
        this.aeratorStrategyService = aeratorStrategyService;
        this.simSettingService = simSettingService;
        this.pondConfigService = pondConfigService;
        this.electricityPriceService = electricityPriceService;
        this.historyService = historyService;
        this.mapper = mapper;
    }

    public List<AgentTool> all() {
        return List.of(
                tool("inspect_twin",
                        "孪生值守分析。实时四项水质、最近告警及恢复、固定开关60分钟预测、24小时电价调度与基线对比、历史回测。summer仅影响调度推演。",
                        object(props("pondId",prop("integer","塘口 ID"),"scenario",prop("string","current 当前参数或 summer 高温高密度")),List.of("pondId")),
                        (args,ctx) -> json(briefs.inspect(pondId(args),args.path("scenario").asText("current")))),
                tool("get_current_time",
                        "查询现实世界的当前日期、时间、星期和时区。用户问“现在几点”“今天几号/星期几”，或需要基于现实时间计算间隔时调用。注意：这是服务器所在现实世界的时间，不是鱼塘时间。",
                        object(props(
                                "timezone", prop("string", "可选，IANA 时区，如 Asia/Shanghai、UTC，默认使用服务器时区")),
                                List.of()),
                        (args, ctx) -> currentTime(args)),

                tool("list_ponds",
                        "列出当前用户可见的前100口运行中鱼塘的 pondId 和名称。当用户提到“所有鱼塘”“哪口塘”或需要确定 pondId 时先调用。",
                        object(new LinkedHashMap<>(), List.of()),
                        (args, ctx) -> listPonds()),

                tool("get_pond_realtime",
                        "查询指定鱼塘的实时状态：当前溶氧、水温、增氧机开关、暂停状态、增氧功率档位、开机/关机/安全阈值，以及未来一段时间的预测最低溶氧。用户问“现在/当前”数据时调用。",
                        object(props(
                                "pondId", prop("integer", "鱼塘 id，可先调用 list_ponds 获取"),
                                "predictMinutes", prop("integer", "预测未来多少分钟，0-240，默认 30")),
                                List.of("pondId")),
                        (args, ctx) -> realtime(args)),

                tool("measure_ph",
                        "测量指定鱼塘当前 pH，并返回适宜区间（6.5-8.5）、状态（偏酸/适宜/偏碱）和最近趋势。用户问“pH 多少”“水质酸碱度”“pH 是否正常”时调用。pH 是辅助指标，不参与自动增氧决策。",
                        object(props("pondId", prop("integer", "鱼塘 id，可先调用 list_ponds 获取")),
                                List.of("pondId")),
                        (args, ctx) -> measurePh(args)),

                tool("get_pond_history",
                        "查询内存中的最近采样点（通常只有最近数小时到数天，取决于采样间隔），返回首值、末值、最小值、最大值等趋势摘要。用户只问“最近一小时/刚刚的变化”时调用；按日期查询请用 query_pond_history。",
                        object(props(
                                "pondId", prop("integer", "鱼塘 id"),
                                "limit", prop("integer", "返回的采样点数量，1-200，默认 60")),
                                List.of("pondId")),
                        (args, ctx) -> history(args)),

                tool("query_pond_history",
                        "查询已落库的鱼塘历史记录（最多最近 31 天），支持按日期范围统计溶氧、水温、增氧时长和低溶氧时长。用户问“昨天/前天/上周/最近一周/某一天/这个月”的历史情况时调用。只传 days 即可从鱼塘当前时间往前查；日期用 ISO 格式。",
                        object(props(
                                "pondId", prop("integer", "鱼塘 id"),
                                "from", prop("string", "开始时间，ISO 格式，如 2026-11-05T08:00:00 或 2026-11-05；不传时按 days 从结束时间往前推"),
                                "to", prop("string", "结束时间，ISO 格式；不传默认鱼塘当前时间"),
                                "days", prop("integer", "未传 from 时往前查多少天，1-31，默认 1")),
                                List.of("pondId")),
                        (args, ctx) -> persistedHistory(args)),

                tool("compare_ponds",
                        "对比多口鱼塘的实时溶氧、水温、增氧机状态和预测最低值。用户问“对比”“哪口塘更危险”时调用；不传 pondIds 则对比全部鱼塘（最多 4 口）。",
                        object(props(
                                "pondIds", arrayProp("要对比的鱼塘 id 列表，最多 4 个"),
                                "predictMinutes", prop("integer", "预测未来多少分钟，0-240，默认 30")),
                                List.of()),
                        (args, ctx) -> compare(args)),

                tool("list_alerts",
                        "分页查询告警记录，可按鱼塘、状态（active/acknowledged）、等级（warning/critical 等）筛选。用户问“有哪些告警”“最近的告警”时调用。",
                        object(props(
                                "pondId", prop("integer", "可选，只查某个鱼塘"),
                                "status", prop("string", "可选，告警状态"),
                                "level", prop("string", "可选，告警等级"),
                                "limit", prop("integer", "返回条数，1-50，默认 20")),
                                List.of()),
                        (args, ctx) -> alerts(args)),

                tool("list_aerator_logs",
                        "分页查询增氧机的开关动作记录，包含触发原因、当时溶氧、操作人。用户问“增氧机什么时候开过”“最近的增氧记录”时调用。",
                        object(props(
                                "pondId", prop("integer", "可选，只查某个鱼塘"),
                                "action", prop("string", "可选，动作类型，如 auto_on/auto_off/manual_on/manual_off"),
                                "limit", prop("integer", "返回条数，1-50，默认 20")),
                                List.of()),
                        (args, ctx) -> aeratorLogs(args)),

                tool("get_aerator_strategy",
                        "查询指定鱼塘的增氧策略：控制模式、开机/关机阈值、安全下限、提前开机分钟数、手动开关状态。",
                        object(props("pondId", prop("integer", "鱼塘 id")), List.of("pondId")),
                        (args, ctx) -> strategy(args)),

                tool("get_pond_settings",
                        "查询指定鱼塘的运行设置：安全否决是否启用、计算步长、采样间隔。",
                        object(props("pondId", prop("integer", "鱼塘 id")), List.of("pondId")),
                        (args, ctx) -> settings(args)),

                tool("get_pond_config",
                        "查询指定鱼塘的水体模型参数：温度模式、基础水温、日温差、溶氧范围、产氧/耗氧系数、增氧速率。",
                        object(props("pondId", prop("integer", "鱼塘 id")), List.of("pondId")),
                        (args, ctx) -> pondConfig(args)),

                tool("get_electricity",
                        "查询当前分时电价配置：峰/平/谷时段、每小时电价、当前所处时段与电价。",
                        object(new LinkedHashMap<>(), List.of()),
                        (args, ctx) -> electricity(ctx)),

                tool("predict_do",
                        "用物理模型预测指定鱼塘未来 N 分钟的溶氧走势，返回最低值、最高值、结束值，以及抽样后的预测点。预测基于当前增氧机状态不变。",
                        object(props(
                                "pondId", prop("integer", "鱼塘 id"),
                                "minutes", prop("integer", "预测时长，1-240 分钟，默认 30")),
                                List.of("pondId")),
                        (args, ctx) -> predict(args)),

                tool("get_pond_report",
                        "生成指定鱼塘的一份体检报告，一次性汇总实时状态、溶氧趋势、最近告警、电价时段，供你直接给用户下结论。用户说\"体检\"\"全面看看\"\"这口塘怎么样\"\"生成报告\"\"周报\"时调用，省得逐个调工具。",
                        object(props(
                                "pondId", prop("integer", "鱼塘 id，可先调用 list_ponds 获取")),
                                List.of("pondId")),
                        (args, ctx) -> pondReport(args))
        );
    }

    private AgentTool tool(String name, String description, Map<String, Object> parameters,
                           java.util.function.BiFunction<JsonNode, ToolContext, String> handler) {
        return new SimpleAgentTool(new LlmModels.ToolSpec(name, description, parameters),
                true,
                (args, ctx) -> handler.apply(args == null ? mapper.createObjectNode() : args, ctx),
                null);
    }

    private String currentTime(JsonNode args) {
        String timezone = textArg(args, "timezone");
        ZoneId zone;
        try {
            zone = timezone == null ? ZoneId.systemDefault() : ZoneId.of(timezone);
        } catch (DateTimeException e) {
            throw new BusinessException("时区格式不正确：" + timezone + "，示例 Asia/Shanghai 或 UTC");
        }

        ZonedDateTime now = ZonedDateTime.now(zone);
        ObjectNode node = mapper.createObjectNode();
        node.put("date", now.toLocalDate().toString());
        node.put("time", now.format(TIME_FORMAT));
        node.put("weekday", weekdayOf(now.getDayOfWeek()));
        node.put("timezone", zone.getId());
        node.put("datetime", now.format(DateTimeFormatter.ISO_OFFSET_DATE_TIME));
        node.put("epochMillis", now.toInstant().toEpochMilli());
        node.put("note", "现实世界时间，不是鱼塘时间；查鱼塘时间请用 get_pond_realtime");
        return json(node);
    }

    private static String weekdayOf(DayOfWeek day) {
        return switch (day) {
            case MONDAY -> "星期一";
            case TUESDAY -> "星期二";
            case WEDNESDAY -> "星期三";
            case THURSDAY -> "星期四";
            case FRIDAY -> "星期五";
            case SATURDAY -> "星期六";
            case SUNDAY -> "星期日";
        };
    }

    private List<Long> availableIds() {
        var visible = new java.util.HashSet<>(access.visiblePondIds());
        return pondManager.pondIds().stream().filter(visible::contains).toList();
    }

    private String listPonds() {
        ArrayNode arr = mapper.createArrayNode();
        for (Long id : availableIds().stream().limit(100).toList()) {
            ObjectNode node = arr.addObject();
            node.put("pondId", id);
            node.put("name", pondManager.nameOf(id));
        }
        return json(arr);
    }

    private String realtime(JsonNode args) {
        long pondId = pondId(args);
        int predictMinutes = clamp(intArg(args, "predictMinutes", 30), 0, 240);
        SimulationEngine engine = requireEngine(pondId);
        PondSnapshot snapshot = engine.getSnapshot();
        StrategyParams strategy = engine.getStrategyParams();

        ObjectNode node = mapper.createObjectNode();
        node.put("pondId", pondId);
        node.put("pondName", pondManager.nameOf(pondId));
        node.put("pondTime", snapshot.pondTime().toString());
        node.put("currentDo", round2(snapshot.currentDo()));
        node.put("temperature", round2(snapshot.temperature()));
        node.put("ph", round2(snapshot.ph()));
        node.put("phStatus", PhGuard.status(snapshot.ph()));
        node.put("phComfortMin", PhGuard.COMFORT_MIN);
        node.put("phComfortMax", PhGuard.COMFORT_MAX);
        node.put("temperatureStatus", TemperatureGuard.status(snapshot.temperature()).getDesc());
        node.put("temperatureComfortMin", TemperatureGuard.COMFORT_MIN);
        node.put("temperatureComfortMax", TemperatureGuard.COMFORT_MAX);
        node.put("aeratorOn", snapshot.aeratorOn());
        node.put("paused", snapshot.paused());
        node.put("gear", snapshot.speed());
        node.put("gearDesc", snapshot.speed() + " 档（实际功率 = 额定功率 × " + snapshot.speed() + "）");
        node.put("elapsedMinutes", snapshot.elapsedMinutes());

        ObjectNode thresholds = node.putObject("thresholds");
        thresholds.put("safetyFloor", round2(strategy.safetyFloor()));
        thresholds.put("onThreshold", round2(strategy.onThreshold()));
        thresholds.put("offThreshold", round2(strategy.offThreshold()));
        // 辅助指标的安全线，供模型判断是否需要换水
        thresholds.put("phMin", PhGuard.COMFORT_MIN);
        thresholds.put("phMax", PhGuard.COMFORT_MAX);
        thresholds.put("ammoniaMax", AmmoniaGuard.SAFE_MAX);

        if (predictMinutes > 0) {
            List<DoPoint> prediction = engine.predict(predictMinutes);
            node.put("predictMinutes", predictMinutes);
            node.put("predictedMin", round2(prediction.stream()
                    .mapToDouble(DoPoint::doValue).min().orElse(snapshot.currentDo())));
        }
        node.put("dataUnit", "溶氧 mg/L，水温 ℃，pH 无量纲");
        return json(node);
    }

    private String measurePh(JsonNode args) {
        long pondId = pondId(args);
        SimulationEngine engine = requireEngine(pondId);
        PondSnapshot snapshot = engine.getSnapshot();
        double ph = snapshot.ph();

        ObjectNode node = mapper.createObjectNode();
        node.put("pondId", pondId);
        node.put("pondName", pondManager.nameOf(pondId));
        node.put("pondTime", snapshot.pondTime().toString());
        node.put("ph", round2(ph));
        node.put("status", PhGuard.status(ph));
        node.put("comfortMin", PhGuard.COMFORT_MIN);
        node.put("comfortMax", PhGuard.COMFORT_MAX);
        node.put("dataUnit", "pH 无量纲");

        List<DoPoint> recent = engine.getHistory(120);
        List<DoPoint> valid = recent == null ? List.of()
                : recent.stream().filter(point -> point != null && point.ph() > 0).toList();
        if (!valid.isEmpty()) {
            double first = valid.get(0).ph();
            double last = valid.get(valid.size() - 1).ph();
            node.put("recentMin", round2(valid.stream().mapToDouble(DoPoint::ph).min().orElse(ph)));
            node.put("recentMax", round2(valid.stream().mapToDouble(DoPoint::ph).max().orElse(ph)));
            node.put("recentChange", round2(last - first));
            node.put("recentSamples", valid.size());
        }
        node.put("note", "pH 是辅助水质指标，不参与自动增氧决策；适宜区间 6.5-8.5。");
        return json(node);
    }

    private String history(JsonNode args) {
        long pondId = pondId(args);
        int limit = clamp(intArg(args, "limit", 60), 1, 200);
        List<DoPoint> points = requireEngine(pondId).getHistory(limit);

        ObjectNode node = mapper.createObjectNode();
        node.put("pondId", pondId);
        node.put("pondName", pondManager.nameOf(pondId));
        node.put("count", points.size());
        if (points.isEmpty()) {
            node.put("note", "当前内存中还没有历史采样点");
            return json(node);
        }

        DoPoint first = points.get(0);
        DoPoint last = points.get(points.size() - 1);
        node.put("firstDo", first.doValue());
        node.put("lastDo", last.doValue());
        node.put("minDo", points.stream().mapToDouble(DoPoint::doValue).min().orElse(0));
        node.put("maxDo", points.stream().mapToDouble(DoPoint::doValue).max().orElse(0));
        List<DoPoint> phPoints = points.stream().filter(point -> point.ph() > 0).toList();
        if (!phPoints.isEmpty()) {
            node.put("firstPh", round2(phPoints.get(0).ph()));
            node.put("lastPh", round2(phPoints.get(phPoints.size() - 1).ph()));
            node.put("minPh", round2(phPoints.stream().mapToDouble(DoPoint::ph).min().orElse(0)));
            node.put("maxPh", round2(phPoints.stream().mapToDouble(DoPoint::ph).max().orElse(0)));
        }
        node.put("firstMinuteOffset", first.minuteOffset());
        node.put("lastMinuteOffset", last.minuteOffset());

        ArrayNode arr = node.putArray("points");
        int step = Math.max(1, points.size() / 60);
        for (int i = 0; i < points.size(); i += step) {
            DoPoint point = points.get(i);
            ObjectNode item = arr.addObject();
            item.put("minuteOffset", point.minuteOffset());
            item.put("currentDo", point.doValue());
            item.put("temperature", point.temperature());
            item.put("ph", point.ph());
            item.put("aeratorOn", point.aeratorOn());
        }
        return json(node);
    }

    private String persistedHistory(JsonNode args) {
        long pondId = pondId(args);
        int days = clamp(intArg(args, "days", 1), 1, 31);
        LocalDateTime to = historyTimeArg(args, "to", true);
        LocalDateTime from = historyTimeArg(args, "from", false);

        if (from == null) {
            LocalDateTime anchor = to;
            if (anchor == null) {
                PondSnapshot snapshot = requireEngine(pondId).getSnapshot();
                anchor = snapshot == null ? null : snapshot.pondTime();
            }
            if (anchor == null) {
                throw new BusinessException("鱼塘时间尚未初始化，暂时无法查询历史记录");
            }
            from = anchor.minusDays(days);
        }

        HistoryQueryDTO query = new HistoryQueryDTO();
        query.setPondId(pondId);
        query.setFrom(from);
        query.setTo(to);
        HistorySeriesVO series = historyService.series(query);

        ObjectNode node = mapper.createObjectNode();
        node.put("pondId", series.getPondId());
        node.put("pondName", series.getPondName());
        node.put("from", series.getFrom().toString());
        node.put("to", series.getTo().toString());
        node.put("currentPondTime", series.getCurrentPondTime().toString());
        node.put("retentionDays", series.getRetentionDays());
        node.put("sampleCount", series.getSampleCount());
        node.put("bucketMinutes", series.getBucketMinutes());
        node.put("dataUnit", "溶氧 mg/L，水温 ℃，时长分钟");

        HistorySeriesVO.Summary summary = series.getSummary();
        ObjectNode summaryNode = node.putObject("summary");
        summaryNode.put("avgDo", summary.avgDo());
        summaryNode.put("minDo", summary.minDo());
        summaryNode.put("maxDo", summary.maxDo());
        summaryNode.put("avgTemperature", summary.avgTemperature());
        summaryNode.put("minTemperature", summary.minTemperature());
        summaryNode.put("maxTemperature", summary.maxTemperature());
        summaryNode.put("avgPh", summary.avgPh());
        summaryNode.put("minPh", summary.minPh());
        summaryNode.put("maxPh", summary.maxPh());
        summaryNode.put("aeratorMinutes", summary.aeratorMinutes());
        summaryNode.put("lowDoMinutes", summary.lowDoMinutes());
        summaryNode.put("onThreshold", summary.onThreshold());
        summaryNode.put("offThreshold", summary.offThreshold());
        summaryNode.put("safetyFloor", summary.safetyFloor());

        List<HistorySeriesVO.Point> points = series.getPoints();
        ArrayNode arr = node.putArray("points");
        int step = Math.max(1, (int) Math.ceil(points.size() / 60.0));
        for (int i = 0; i < points.size(); i += step) {
            HistorySeriesVO.Point point = points.get(i);
            ObjectNode item = arr.addObject();
            item.put("time", point.time().toString());
            item.put("doValue", point.doValue());
            item.put("temperature", point.temperature());
            item.put("ph", point.ph());
            item.put("aeratorOn", point.aeratorOn());
        }
        if (points.isEmpty()) {
            node.put("note", "该时间范围没有历史采样");
        } else {
            node.put("pointsSampled", arr.size());
            node.put("note", "以上为聚合后的趋势点；数据最多保留 " + series.getRetentionDays() + " 天");
        }
        return json(node);
    }

    private String compare(JsonNode args) {
        List<Long> ids = pondIdsArg(args);
        if (ids.isEmpty()) {
            ids = availableIds().stream().limit(4).toList();
        }
        if (ids.size() > 4) {
            throw new BusinessException("一次最多对比 4 口鱼塘");
        }
        int predictMinutes = clamp(intArg(args, "predictMinutes", 30), 0, 240);

        ArrayNode arr = mapper.createArrayNode();
        for (Long id : ids) {
            access.requireVisible(id);
            SimulationEngine engine = requireEngine(id);
            PondSnapshot snapshot = engine.getSnapshot();
            StrategyParams strategy = engine.getStrategyParams();
            ObjectNode node = arr.addObject();
            node.put("pondId", id);
            node.put("pondName", pondManager.nameOf(id));
            node.put("currentDo", round2(snapshot.currentDo()));
            node.put("temperature", round2(snapshot.temperature()));
            node.put("ph", round2(snapshot.ph()));
            node.put("phStatus", PhGuard.status(snapshot.ph()));
            node.put("aeratorOn", snapshot.aeratorOn());
            node.put("paused", snapshot.paused());
            node.put("safetyFloor", round2(strategy.safetyFloor()));
            node.put("onThreshold", round2(strategy.onThreshold()));
            if (predictMinutes > 0) {
                List<DoPoint> prediction = engine.predict(predictMinutes);
                node.put("predictedMin", round2(prediction.stream()
                        .mapToDouble(DoPoint::doValue).min().orElse(snapshot.currentDo())));
            }
        }
        ObjectNode root = mapper.createObjectNode();
        root.set("ponds", arr);
        root.put("predictMinutes", predictMinutes);
        root.put("dataUnit", "溶氧 mg/L，水温 ℃，pH 无量纲");
        return json(root);
    }

    private String alerts(JsonNode args) {
        AlertQueryDTO dto = new AlertQueryDTO();
        dto.setPage(1);
        dto.setSize(clamp(intArg(args, "limit", 20), 1, 50));
        if (args.hasNonNull("pondId")) {
            dto.setPondId(pondId(args));
        }
        dto.setStatus(textArg(args, "status"));
        dto.setLevel(textArg(args, "level"));

        PageResult<AlertVO> page = alertService.pageQuery(dto);
        ObjectNode root = mapper.createObjectNode();
        root.put("total", page.getTotal());
        ArrayNode records = root.putArray("records");
        for (AlertVO alert : page.getRecords()) {
            ObjectNode node = records.addObject();
            node.put("id", alert.getId());
            node.put("pondId", alert.getPondId());
            node.put("pondName", alert.getPondId() == null ? null : pondManager.nameOf(alert.getPondId()));
            node.put("type", alert.getAlertTypeDesc());
            node.put("level", alert.getLevelDesc());
            node.put("status", alert.getStatusDesc());
            node.put("message", alert.getMessage());
            putNumber(node, "doValue", alert.getDoValue());
            node.put("pondTime", alert.getPondTime() == null ? null : alert.getPondTime().toString());
            node.put("recoverySeconds", alert.getRecoverySeconds());
        }
        return json(root);
    }

    private String aeratorLogs(JsonNode args) {
        AeratorLogQueryDTO dto = new AeratorLogQueryDTO();
        dto.setPage(1);
        dto.setSize(clamp(intArg(args, "limit", 20), 1, 50));
        if (args.hasNonNull("pondId")) {
            dto.setPondId(pondId(args));
        }
        dto.setAction(textArg(args, "action"));
        dto.setStartTime(dateTimeArg(args, "startTime"));
        dto.setEndTime(dateTimeArg(args, "endTime"));

        PageResult<AeratorLogVO> page = aeratorLogService.pageQuery(dto);
        ObjectNode root = mapper.createObjectNode();
        root.put("total", page.getTotal());
        ArrayNode records = root.putArray("records");
        for (AeratorLogVO log : page.getRecords()) {
            ObjectNode node = records.addObject();
            node.put("id", log.getId());
            node.put("pondId", log.getPondId());
            node.put("pondName", log.getPondId() == null ? null : pondManager.nameOf(log.getPondId()));
            node.put("action", log.getActionDesc());
            node.put("reason", log.getTriggerReason());
            putNumber(node, "doValue", log.getDoValue());
            node.put("operator", log.getOperator());
            node.put("pondTime", log.getPondTime() == null ? null : log.getPondTime().toString());
        }
        return json(root);
    }

    private String strategy(JsonNode args) {
        long pondId = pondId(args);
        requireEngine(pondId);
        return json(mapper.valueToTree(aeratorStrategyService.getStrategy(pondId)));
    }

    private String settings(JsonNode args) {
        long pondId = pondId(args);
        requireEngine(pondId);
        return json(mapper.valueToTree(simSettingService.getSetting(pondId)));
    }

    private String pondConfig(JsonNode args) {
        long pondId = pondId(args);
        requireEngine(pondId);
        return json(mapper.valueToTree(pondConfigService.getConfig(pondId)));
    }

    private String electricity(ToolContext context) {
        Long pondId = context.activePondId() != null ? context.activePondId()
                : availableIds().stream().findFirst()
                .orElseThrow(() -> new BusinessException("还没有可查看的鱼塘"));
        access.requireVisible(pondId);
        ObjectNode node = mapper.valueToTree(electricityPriceService.getConfig(pondId));
        node.put("note", "分时电价：峰时段电价高、谷时段电价低。增氧机实际功率 = 额定功率 × 当前档位，档位越高越耗电，结合当前时段选择档位可省电。");
        return json(node);
    }

    private String predict(JsonNode args) {
        long pondId = pondId(args);
        int minutes = clamp(intArg(args, "minutes", 30), 1, 240);
        SimulationEngine engine = requireEngine(pondId);
        PondSnapshot snapshot = engine.getSnapshot();
        List<DoPoint> points = engine.predict(minutes);
        if (points.isEmpty()) {
            return json(mapper.createObjectNode()
                    .put("pondId", pondId)
                    .put("note", "没有可用的预测数据"));
        }

        ObjectNode node = mapper.createObjectNode();
        node.put("pondId", pondId);
        node.put("pondName", pondManager.nameOf(pondId));
        node.put("minutes", minutes);
        node.put("currentDo", round2(snapshot.currentDo()));
        node.put("aeratorOn", snapshot.aeratorOn());
        node.put("predictedMin", round2(points.stream()
                .mapToDouble(DoPoint::doValue).min().orElse(snapshot.currentDo())));
        node.put("predictedMax", round2(points.stream()
                .mapToDouble(DoPoint::doValue).max().orElse(snapshot.currentDo())));
        node.put("predictedEnd", points.get(points.size() - 1).doValue());
        node.put("note", "预测基于当前增氧机状态保持不变");

        ArrayNode arr = node.putArray("points");
        int step = Math.max(1, points.size() / 60);
        for (int i = 0; i < points.size(); i += step) {
            DoPoint point = points.get(i);
            ObjectNode item = arr.addObject();
            item.put("minuteOffset", point.minuteOffset());
            item.put("currentDo", point.doValue());
        }
        return json(node);
    }

    // ------------------------------------------------------------------

    private SimulationEngine requireEngine(long pondId) {
        if (!pondManager.pondIds().contains(pondId)) {
            throw new BusinessException("鱼塘不存在：" + pondId + "，请先调用 list_ponds");
        }
        return pondManager.requireEngine(pondId);
    }

    private long pondId(JsonNode args) {
        if (args == null || !args.hasNonNull("pondId")) {
            throw new BusinessException("请提供 pondId，可先调用 list_ponds 获取");
        }
        JsonNode node = args.get("pondId");
        if (!node.isIntegralNumber() || !node.canConvertToLong() || node.longValue()<1) throw new BusinessException("塘口编号应为正整数");
        access.requireVisible(node.longValue());
        return node.longValue();
    }

    private static List<Long> pondIdsArg(JsonNode args) {
        List<Long> ids = new ArrayList<>();
        JsonNode node = args == null ? null : args.get("pondIds");
        if (node == null || node.isNull()) {
            return ids;
        }
        if (node.isArray()) {
            for (JsonNode item : node) {
                if (item.canConvertToLong()) {
                    ids.add(item.asLong());
                }
            }
        } else if (node.isTextual()) {
            for (String part : node.asText().split(",")) {
                String trimmed = part.trim();
                if (!trimmed.isEmpty()) {
                    try {
                        ids.add(Long.parseLong(trimmed));
                    } catch (NumberFormatException e) {
                        throw new BusinessException("pondIds 格式错误：" + trimmed);
                    }
                }
            }
        } else if (node.canConvertToLong()) {
            ids.add(node.asLong());
        }
        return ids;
    }

    private static int intArg(JsonNode args, String name, int fallback) {
        JsonNode node = args == null ? null : args.get(name);
        if (node == null || node.isNull() || !node.canConvertToInt()) {
            return fallback;
        }
        return node.asInt();
    }

    private static String textArg(JsonNode args, String name) {
        JsonNode node = args == null ? null : args.get(name);
        if (node == null || node.isNull() || !node.isTextual()) {
            return null;
        }
        String value = node.asText().trim();
        return value.isEmpty() ? null : value;
    }

    private static LocalDateTime dateTimeArg(JsonNode args, String name) {
        String value = textArg(args, name);
        if (value == null) {
            return null;
        }
        try {
            return LocalDateTime.parse(value);
        } catch (DateTimeParseException e) {
            throw new BusinessException(name + " 需要 ISO 时间格式，例如 2026-11-05T08:00:00");
        }
    }

    /** 历史记录参数：允许 ISO 日期时间，也允许只写日期（开始取 00:00:00，结束取 23:59:59）。 */
    private static LocalDateTime historyTimeArg(JsonNode args, String name, boolean endOfDay) {
        String value = textArg(args, name);
        if (value == null) {
            return null;
        }
        String normalized = value.replace(' ', 'T');
        try {
            if (normalized.length() == 10) {
                LocalDate date = LocalDate.parse(normalized);
                return endOfDay ? date.atTime(23, 59, 59) : date.atStartOfDay();
            }
            return LocalDateTime.parse(normalized);
        } catch (DateTimeParseException e) {
            throw new BusinessException(name + " 需要 ISO 时间格式，例如 2026-11-05T08:00:00，或只写日期 2026-11-05");
        }
    }

    private static void putNumber(ObjectNode node, String field, java.math.BigDecimal value) {
        if (value == null) {
            node.putNull(field);
        } else {
            node.put(field, value);
        }
    }

    private static int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }

    private static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }

    /** 鱼塘体检报告：把实时、趋势、告警、电价聚合成一份，LLM 据此直接给结论 */
    private String pondReport(JsonNode args) {
        long pondId = pondId(args);
        ObjectNode report = mapper.createObjectNode();
        report.put("pondId", pondId);
        report.put("pondName", pondManager.nameOf(pondId));

        // 实时状态（复用 realtime，但去掉预测部分，简化）
        SimulationEngine engine = requireEngine(pondId);
        PondSnapshot snapshot = engine.getSnapshot();
        StrategyParams strategy = engine.getStrategyParams();
        report.put("pondTime", snapshot.pondTime().toString());
        report.put("currentDo", round2(snapshot.currentDo()));
        report.put("temperature", round2(snapshot.temperature()));
        report.put("ph", round2(snapshot.ph()));
        // 氨氮：换水判断要用，之前报告里没有这一项
        report.put("ammonia", round3(snapshot.ammonia()));
        report.put("aeratorOn", snapshot.aeratorOn());
        report.put("gear", snapshot.speed());
        ObjectNode waterQuality = report.putObject("waterQuality");
        waterQuality.put("phStatus", PhGuard.status(snapshot.ph()));
        waterQuality.put("phOutOfRange", PhGuard.isHigh(snapshot.ph()) || PhGuard.isLow(snapshot.ph()));
        waterQuality.put("ammoniaStatus", snapshot.ammonia() > AmmoniaGuard.SAFE_MAX ? "偏高" : "正常");
        waterQuality.put("recommendExchange",
                (PhGuard.isHigh(snapshot.ph()) || PhGuard.isLow(snapshot.ph()))
                        || snapshot.ammonia() > AmmoniaGuard.SAFE_MAX);
        ObjectNode thresholds = report.putObject("thresholds");
        thresholds.put("safetyFloor", round2(strategy.safetyFloor()));
        thresholds.put("onThreshold", round2(strategy.onThreshold()));
        thresholds.put("offThreshold", round2(strategy.offThreshold()));

        // 最近采样趋势
        List<DoPoint> points = engine.getHistory(120);
        if (!points.isEmpty()) {
            report.put("recentMinDo", points.stream().mapToDouble(DoPoint::doValue).min().orElse(0));
            report.put("recentMaxDo", points.stream().mapToDouble(DoPoint::doValue).max().orElse(0));
            report.put("sampleCount", points.size());
        }

        // 最近告警（未处理的优先）
        AlertQueryDTO alertDto = new AlertQueryDTO();
        alertDto.setPage(1);
        alertDto.setSize(5);
        alertDto.setPondId(pondId);
        PageResult<AlertVO> alertPage = alertService.pageQuery(alertDto);
        report.put("alertTotal", alertPage.getTotal());
        ArrayNode alerts = report.putArray("recentAlerts");
        for (AlertVO alert : alertPage.getRecords()) {
            ObjectNode a = alerts.addObject();
            a.put("type", alert.getAlertTypeDesc());
            a.put("level", alert.getLevelDesc());
            a.put("status", alert.getStatusDesc());
            a.put("message", alert.getMessage());
        }

        // 当前电价时段
        ElectricityVO price = electricityPriceService.getConfig(pondId);
        if (price != null && price.getCurrent() != null) {
            report.put("currentPeriod", price.getCurrent().periodDesc());
            report.put("currentPrice", price.getCurrent().price().doubleValue());
        }

        report.put("note", "报告仅为当前快照；给用户结论时先说溶氧是否安全，再给建议。");
        return json(report);
    }

    private String json(JsonNode node) {
        return node.toString();
    }

    private static LlmModels.ToolSpec spec(String name, String description, Map<String, Object> parameters) {
        return new LlmModels.ToolSpec(name, description, parameters);
    }

    private static Map<String, Object> object(Map<String, Object> properties, List<String> required) {
        Map<String, Object> schema = new LinkedHashMap<>();
        schema.put("type", "object");
        schema.put("properties", properties);
        if (!required.isEmpty()) {
            schema.put("required", required);
        }
        return schema;
    }

    private static Map<String, Object> props(Object... pairs) {
        Map<String, Object> map = new LinkedHashMap<>();
        for (int i = 0; i < pairs.length; i += 2) {
            map.put((String) pairs[i], pairs[i + 1]);
        }
        return map;
    }

    private static Map<String, Object> prop(String type, String description) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("type", type);
        map.put("description", description);
        return map;
    }

    private static Map<String, Object> arrayProp(String description) {
        Map<String, Object> items = new LinkedHashMap<>();
        items.put("type", "integer");
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("type", "array");
        map.put("items", items);
        map.put("description", description);
        return map;
    }

    private static double round3(double value) {
        return Math.round(value * 1000.0) / 1000.0;
    }
}

