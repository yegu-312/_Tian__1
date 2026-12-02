package com.example.fished.common;

/**
 * 从「江西省南昌市南昌县」这类地址串中提取城市与县区。
 * 客户端只提交 addressRegion，管理端筛选需要结构化的 city/county，这里统一补齐。
 */
public final class RegionResolver {

    private RegionResolver() {
    }

    public static String resolveCity(String provided, String addressRegion) {
        if (provided != null && !provided.isBlank()) {
            return provided.trim();
        }
        String region = normalize(addressRegion);
        int cityEnd = region.indexOf('市');
        return cityEnd >= 0 ? region.substring(0, cityEnd + 1) : null;
    }

    public static String resolveCounty(String provided, String addressRegion) {
        if (provided != null && !provided.isBlank()) {
            return provided.trim();
        }
        String region = normalize(addressRegion);
        int cityEnd = region.indexOf('市');
        if (cityEnd < 0 || cityEnd + 1 >= region.length()) {
            return null;
        }
        return region.substring(cityEnd + 1);
    }

    private static String normalize(String addressRegion) {
        if (addressRegion == null) {
            return "";
        }
        String region = addressRegion.trim().replaceAll("\\s+", "");
        int provinceEnd = region.indexOf('省');
        if (provinceEnd >= 0) {
            region = region.substring(provinceEnd + 1);
        }
        return region;
    }
}
