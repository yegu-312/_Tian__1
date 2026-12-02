package com.example.fished.common;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class RegionResolverTest {

    @Test
    void parsesJiangxiCityAndCounty() {
        assertEquals("南昌市", RegionResolver.resolveCity(null, "江西省南昌市南昌县"));
        assertEquals("南昌县", RegionResolver.resolveCounty(null, "江西省南昌市南昌县"));
        assertEquals("上饶市", RegionResolver.resolveCity(null, "江西省上饶市德兴市"));
        assertEquals("德兴市", RegionResolver.resolveCounty(null, "江西省上饶市德兴市"));
    }

    @Test
    void parsesMunicipalityWithoutProvincePrefix() {
        assertEquals("北京市", RegionResolver.resolveCity(null, "北京市朝阳区"));
        assertEquals("朝阳区", RegionResolver.resolveCounty(null, "北京市朝阳区"));
    }

    @Test
    void keepsExplicitValuesAndHandlesEmptyRegion() {
        assertEquals("赣州市", RegionResolver.resolveCity("赣州市", null));
        assertEquals("章贡区", RegionResolver.resolveCounty("章贡区", null));
        assertNull(RegionResolver.resolveCity(null, null));
        assertNull(RegionResolver.resolveCounty(null, "江西省南昌市"));
    }
}
