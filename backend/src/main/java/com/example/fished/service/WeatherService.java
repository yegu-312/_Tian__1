package com.example.fished.service;

import com.example.fished.vo.WeatherVO;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.List;
import java.util.Random;

/**
 * 天气服务：优先调用在线天气接口（Open-Meteo，免 Key），
 * 取不到时用"按日期种子生成的本地模型"兜底，保证离线演示也有天气可看。
 * 结果在内存里缓存，默认 30 分钟，避免每次刷新都打外部接口。
 */
@Service
@Slf4j
public class WeatherService {

    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
    private static final String[] WEEK = {"周一", "周二", "周三", "周四", "周五", "周六", "周日"};
    /** 南昌各月平均气温，本地模型兜底用 */
    private static final double[] MONTH_BASE = {5, 7, 12, 18, 23, 27, 30, 29, 25, 19, 12, 7};

    @Value("${app.weather.enabled:true}")
    private boolean enabled;

    @Value("${app.weather.base-url:https://api.open-meteo.com/v1/forecast}")
    private String baseUrl;

    @Value("${app.weather.latitude:28.68}")
    private double latitude;

    @Value("${app.weather.longitude:115.86}")
    private double longitude;

    @Value("${app.weather.city:南昌市}")
    private String city;

    @Value("${app.weather.cache-minutes:30}")
    private int cacheMinutes;

    @Value("${app.weather.timeout-seconds:3}")
    private int timeoutSeconds;

    /** 江西省 11 个地级市坐标，天气按塘口所在城市取 */
    private static final Map<String, double[]> CITY_COORDS = Map.ofEntries(
            Map.entry("南昌市", new double[]{28.68, 115.86}),
            Map.entry("景德镇市", new double[]{29.27, 117.18}),
            Map.entry("萍乡市", new double[]{27.62, 113.85}),
            Map.entry("九江市", new double[]{29.71, 116.00}),
            Map.entry("新余市", new double[]{27.82, 114.92}),
            Map.entry("鹰潭市", new double[]{28.26, 117.07}),
            Map.entry("赣州市", new double[]{25.83, 114.94}),
            Map.entry("吉安市", new double[]{27.11, 114.99}),
            Map.entry("宜春市", new double[]{27.81, 114.42}),
            Map.entry("抚州市", new double[]{27.95, 116.36}),
            Map.entry("上饶市", new double[]{28.45, 117.94}));

    private final ObjectMapper mapper = new ObjectMapper();
    private final Map<String, Cached> cache = new ConcurrentHashMap<>();
    private HttpClient http;

    private record Cached(WeatherVO vo, long at) {
    }

    /** 默认城市（不传/取不到时用） */
    public WeatherVO current() {
        return current(null);
    }

    /**
     * 按城市取天气。city 为空或不在江西省内时回落到默认城市。
     * 每个城市独立缓存，切换塘口不会互相顶掉。
     */
    public WeatherVO current(String cityInput) {
        String city = normalizeCity(cityInput);
        long now = System.currentTimeMillis();
        Cached hit = cache.get(city);
        if (hit != null && now - hit.at() < cacheMinutes * 60_000L) {
            return hit.vo();
        }
        double[] coord = CITY_COORDS.getOrDefault(city, CITY_COORDS.get(defaultCity()));
        WeatherVO result = enabled ? fetchRemote(city, coord) : null;
        if (result == null) {
            result = localModel(city, coord);
        }
        cache.put(city, new Cached(result, now));
        return result;
    }

    /** 「鹰潭」→「鹰潭市」；空值或非江西城市 → 默认城市 */
    private String normalizeCity(String input) {
        if (input == null || input.isBlank()) {
            return defaultCity();
        }
        String city = input.trim();
        if (!city.endsWith("市")) {
            city = city + "市";
        }
        return CITY_COORDS.containsKey(city) ? city : defaultCity();
    }

    private String defaultCity() {
        return CITY_COORDS.containsKey(city) ? city : "南昌市";
    }

    // ---------------------------------------------------------------- 在线

    private WeatherVO fetchRemote(String cityName, double[] coord) {
        try {
            String url = baseUrl
                    + "?latitude=" + coord[0]
                    + "&longitude=" + coord[1]
                    + "&current=temperature_2m,relative_humidity_2m,apparent_temperature,"
                    + "weather_code,wind_speed_10m,wind_direction_10m"
                    + "&daily=weather_code,temperature_2m_max,temperature_2m_min"
                    + "&timezone=Asia%2FShanghai&forecast_days=3";
            HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(timeoutSeconds))
                    .GET().build();
            HttpResponse<String> response = client().send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                log.warn("天气接口返回 {}，改用本地模型", response.statusCode());
                return null;
            }
            return parse(response.body(), cityName);
        } catch (Exception e) {
            log.warn("天气接口不可用（{}），改用本地模型", e.getMessage());
            return null;
        }
    }

    private HttpClient client() {
        if (http == null) {
            http = HttpClient.newBuilder()
                    .connectTimeout(Duration.ofSeconds(timeoutSeconds))
                    .followRedirects(HttpClient.Redirect.NORMAL)
                    .build();
        }
        return http;
    }

    private WeatherVO parse(String body, String cityName) throws Exception {
        JsonNode root = mapper.readTree(body);
        JsonNode cur = root.path("current");
        if (cur.isMissingNode()) {
            return null;
        }
        int code = cur.path("weather_code").asInt();
        double windMs = cur.path("wind_speed_10m").asDouble();
        List<WeatherVO.Day> daily = new ArrayList<>();
        JsonNode d = root.path("daily");
        if (d.has("time")) {
            for (int i = 0; i < d.path("time").size(); i++) {
                LocalDate date = LocalDate.parse(d.path("time").get(i).asText());
                daily.add(new WeatherVO.Day(
                        date.format(DateTimeFormatter.ofPattern("MM-dd")),
                        WEEK[date.getDayOfWeek().getValue() - 1],
                        textOf(d.path("weather_code").get(i).asInt()),
                        iconOf(d.path("weather_code").get(i).asInt()),
                        round1(d.path("temperature_2m_max").get(i).asDouble()),
                        round1(d.path("temperature_2m_min").get(i).asDouble())));
            }
        }
        return new WeatherVO(cityName, textOf(code), iconOf(code),
                round1(cur.path("temperature_2m").asDouble()),
                round1(cur.path("apparent_temperature").asDouble()),
                cur.path("relative_humidity_2m").asInt(),
                round1(windMs),
                windDirOf(cur.path("wind_direction_10m").asInt()),
                "api",
                LocalDateTime.now().format(TIME_FMT),
                daily);
    }

    // ---------------------------------------------------------------- 本地模型

    /** 用日期做种子，同一天内结果稳定，看起来像真实预报 */
    private WeatherVO localModel(String cityName, double[] coord) {
        LocalDate today = LocalDate.now();
        Random random = new Random(today.toEpochDay() * 131L + cityName.hashCode());
        int month = today.getMonthValue();
        double base = MONTH_BASE[month - 1];
        double temp = base + (random.nextDouble() * 6 - 3);

        int code = pickCode(random, month);

        List<WeatherVO.Day> daily = new ArrayList<>();
        for (int i = 0; i < 3; i++) {
            LocalDate date = today.plusDays(i);
            Random dayRandom = new Random(date.toEpochDay() * 131L + cityName.hashCode());
            int dayCode = i == 0 ? code : pickCode(dayRandom, month);
            double center = base + (dayRandom.nextDouble() * 6 - 3);
            daily.add(new WeatherVO.Day(
                    date.format(DateTimeFormatter.ofPattern("MM-dd")),
                    WEEK[date.getDayOfWeek().getValue() - 1],
                    textOf(dayCode),
                    iconOf(dayCode),
                    round1(center + 3 + dayRandom.nextDouble() * 2),
                    round1(center - 4 - dayRandom.nextDouble() * 2)));
        }

        return new WeatherVO(cityName, textOf(code), iconOf(code),
                round1(temp),
                round1(temp - 1.5),
                62 + random.nextInt(25),
                round1(1.0 + random.nextDouble() * 3),
                windDirOf(random.nextInt(360)),
                "local",
                LocalDateTime.now().format(TIME_FMT),
                daily);
    }

    /** 按季节挑天气：冬季不下雷阵雨，夏季多阵雨，避免"反季节"穿帮 */
    private static int pickCode(Random random, int month) {
        int[] winter = {0, 0, 1, 1, 2, 3, 61, 61};
        int[] summer = {0, 1, 2, 2, 80, 80, 95};
        int[] mild = {0, 1, 1, 2, 2, 3, 61, 61, 80};
        int[] pool = (month == 12 || month <= 2) ? winter : (month >= 6 && month <= 9) ? summer : mild;
        return pool[random.nextInt(pool.length)];
    }

    // ---------------------------------------------------------------- 映射

    private static String textOf(int code) {
        if (code == 0) return "晴";
        if (code <= 2) return "多云";
        if (code == 3) return "阴";
        if (code == 45 || code == 48) return "有雾";
        if (code <= 57) return "小雨";
        if (code <= 67) return "中雨";
        if (code <= 77) return "降雪";
        if (code <= 82) return "阵雨";
        if (code <= 86) return "雨夹雪";
        return "雷阵雨";
    }

    private static String iconOf(int code) {
        if (code == 0) return "sun";
        if (code <= 3) return "cloud";
        if (code <= 48) return "cloud";
        if (code <= 77) return "snow";
        if (code <= 82) return "rain";
        return "storm";
    }

    private static String windDirOf(int degree) {
        String[] dirs = {"北", "东北", "东", "东南", "南", "西南", "西", "西北"};
        int index = Math.floorMod((int) Math.round(degree / 45.0), 8);
        return dirs[index] + "风";
    }

    private static double round1(double value) {
        return Math.round(value * 10.0) / 10.0;
    }
}
