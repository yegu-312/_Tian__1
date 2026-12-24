package com.example.fished.mapper;

import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import java.util.List;

public interface RegionMapper {
    record Row(long id, String pondName, String addressCity, String addressCounty,
               int approved, double areaMu, int creates, int disposes, int urgent, int warn, int info) { }

    // 两种一对多关系分别聚合，避免申请和告警相乘。
    @Select("""
        <script>
        SELECT p.id,p.pond_name,p.address_city,p.address_county,
          IF(p.lifecycle='active' OR p.lifecycle IS NULL,1,0) approved, COALESCE(p.area_mu,0) area_mu,
          COALESCE(r.creates,0) creates, COALESCE(r.disposes,0) disposes,
          COALESCE(a.urgent,0) urgent,COALESCE(a.warn,0) warn,COALESCE(a.info,0) info
        FROM pond_config p
        LEFT JOIN (SELECT pond_id,SUM(apply_type='create') creates,SUM(apply_type='dispose') disposes
            FROM pond_apply WHERE is_deleted=0 AND status='pending' GROUP BY pond_id) r ON p.id=r.pond_id
        LEFT JOIN (SELECT pond_id,SUM(level='urgent') urgent,SUM(level='warn') warn,SUM(level='info') info
            FROM alert WHERE is_deleted=0 AND status='pending' GROUP BY pond_id) a ON p.id=a.pond_id
        WHERE p.is_deleted=0 AND p.address_region LIKE '江西省%'
        <if test="city != null">AND p.address_city=#{city}</if>
        <if test="county != null">AND p.address_county=#{county}</if>
        ORDER BY p.id
        </script>
        """)
    List<Row> rows(@Param("city") String city, @Param("county") String county);
}
