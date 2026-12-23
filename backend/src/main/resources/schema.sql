CREATE TABLE IF NOT EXISTS sys_user (
    id BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',
    username VARCHAR(32) NOT NULL COMMENT '登录名',
    password_hash VARCHAR(128) NOT NULL COMMENT 'PBKDF2 密码散列',
    salt VARCHAR(64) NOT NULL COMMENT '随机盐',
    display_name VARCHAR(64) DEFAULT NULL COMMENT '显示名称',
    role VARCHAR(16) NOT NULL DEFAULT 'admin' COMMENT '角色：admin / operator',
    enabled TINYINT NOT NULL DEFAULT 1 COMMENT '1 启用，0 停用',
    create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    is_deleted TINYINT NOT NULL DEFAULT 0 COMMENT '逻辑删除',
    PRIMARY KEY (id),
    UNIQUE KEY uk_sys_user_username (username)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = '系统登录用户';

-- ---------------------------------------------------------------------------
-- 以下 7 张表原先只存在于开发库中，schema.sql 未声明，导致新环境部署缺表、启动失败。
-- 现补全为幂等建表（IF NOT EXISTS），已有库执行无副作用。
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `pond_config` (
    `id` bigint NOT NULL AUTO_INCREMENT,
    `pond_name` varchar(64) COLLATE utf8mb4_general_ci NOT NULL DEFAULT '一号塘',
    `temperature_mode` varchar(16) COLLATE utf8mb4_general_ci NOT NULL DEFAULT 'diurnal',
    `base_temperature` decimal(5,2) NOT NULL DEFAULT '25.00',
    `daily_amplitude` decimal(5,2) NOT NULL DEFAULT '2.00',
    `do_min` decimal(5,2) NOT NULL DEFAULT '3.00',
    `do_max` decimal(5,2) NOT NULL DEFAULT '12.00',
    `produce_coefficient` decimal(6,3) NOT NULL DEFAULT '0.600',
    `consume_coefficient` decimal(6,3) NOT NULL DEFAULT '0.090',
    `aerator_rate` decimal(6,3) NOT NULL DEFAULT '1.200',
    `aerator_power_kw` decimal(6,2) NOT NULL DEFAULT '1.50' COMMENT '增氧机额定功率(kW)',
    `create_time` datetime DEFAULT NULL,
    `update_time` datetime DEFAULT NULL,
    `is_deleted` tinyint NOT NULL DEFAULT '0',
    `address_region` varchar(64) COLLATE utf8mb4_general_ci DEFAULT NULL COMMENT '地址（省市区）',
    `address_detail` varchar(128) COLLATE utf8mb4_general_ci DEFAULT NULL COMMENT '详细地址',
    `area_mu` decimal(8,2) DEFAULT NULL COMMENT '水面面积（亩）',
    `avg_depth` decimal(5,2) DEFAULT NULL COMMENT '平均水深（米）',
    `culture_mode` varchar(16) COLLATE utf8mb4_general_ci DEFAULT NULL COMMENT '养殖模式：土塘/高位池/工厂化/网箱',
    `water_source` varchar(16) COLLATE utf8mb4_general_ci DEFAULT NULL COMMENT '水源：河水/水库/井水/自来水/混合',
    `manager` varchar(32) COLLATE utf8mb4_general_ci DEFAULT NULL COMMENT '责任人',
    `species` varchar(32) COLLATE utf8mb4_general_ci DEFAULT NULL COMMENT '养殖品种',
    `fry_source` varchar(64) COLLATE utf8mb4_general_ci DEFAULT NULL COMMENT '苗种来源',
    `fry_count` int DEFAULT NULL COMMENT '放养数量（尾）',
    `stocking_date` date DEFAULT NULL COMMENT '放养日期',
    `status` varchar(12) COLLATE utf8mb4_general_ci DEFAULT '在养' COMMENT '状态：在养/停养',
    `owner_id` bigint DEFAULT NULL COMMENT '归属用户 sys_user.id',
    `lifecycle` varchar(16) COLLATE utf8mb4_general_ci DEFAULT 'active' COMMENT 'draft/active/dispose_pending/rejected/closed',
    `address_city` varchar(32) COLLATE utf8mb4_general_ci DEFAULT NULL,
    `address_county` varchar(32) COLLATE utf8mb4_general_ci DEFAULT NULL,
    PRIMARY KEY (`id`),
    KEY `idx_pond_region` (`address_city`,`address_county`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `sim_setting` (
    `id` bigint NOT NULL AUTO_INCREMENT,
    `pond_id` bigint NOT NULL DEFAULT '1',
    `safety_veto_enabled` tinyint NOT NULL DEFAULT '1',
    `step_seconds` int NOT NULL DEFAULT '60',
    `sample_interval_sec` int NOT NULL DEFAULT '60',
    `create_time` datetime DEFAULT NULL,
    `update_time` datetime DEFAULT NULL,
    `is_deleted` tinyint NOT NULL DEFAULT '0',
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `aerator_strategy` (
    `id` bigint NOT NULL AUTO_INCREMENT,
    `pond_id` bigint NOT NULL DEFAULT '1',
    `mode` varchar(16) COLLATE utf8mb4_general_ci NOT NULL DEFAULT 'auto',
    `on_threshold` decimal(5,2) NOT NULL DEFAULT '4.00',
    `off_threshold` decimal(5,2) NOT NULL DEFAULT '6.00',
    `safety_floor` decimal(5,2) NOT NULL DEFAULT '2.50',
    `predict_minutes` int NOT NULL DEFAULT '0',
    `manual_on` tinyint NOT NULL DEFAULT '0',
    `create_time` datetime DEFAULT NULL,
    `update_time` datetime DEFAULT NULL,
    `is_deleted` tinyint NOT NULL DEFAULT '0',
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `alert` (
    `id` bigint NOT NULL AUTO_INCREMENT,
    `pond_id` bigint NOT NULL DEFAULT '1',
    `alert_type` varchar(32) COLLATE utf8mb4_general_ci NOT NULL,
    `level` varchar(16) COLLATE utf8mb4_general_ci NOT NULL,
    `status` varchar(16) COLLATE utf8mb4_general_ci NOT NULL DEFAULT 'pending',
    `message` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
    `do_value` decimal(5,2) DEFAULT NULL,
    `pond_time` datetime DEFAULT NULL,
    `ack_time` datetime DEFAULT NULL,
    `ack_by` varchar(64) COLLATE utf8mb4_general_ci DEFAULT NULL,
    `create_time` datetime DEFAULT NULL,
    `update_time` datetime DEFAULT NULL,
    `is_deleted` tinyint NOT NULL DEFAULT '0',
    PRIMARY KEY (`id`),
    KEY `idx_status_level` (`status`,`level`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 告警演变。一次原子 ALTER 同时适用于新库及历史库，旧事件没有复测依据，保留 NULL。
SET @alert_episode_ddl = IF(EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'alert' AND column_name = 'episode_id'
), 'SELECT 1',
   'ALTER TABLE alert
      ADD COLUMN episode_id CHAR(36) DEFAULT NULL,
      ADD COLUMN trigger_value DECIMAL(10,3) DEFAULT NULL,
      ADD COLUMN recovered_pond_time DATETIME DEFAULT NULL,
      ADD COLUMN recovered_value DECIMAL(10,3) DEFAULT NULL,
      ADD COLUMN recovery_seconds BIGINT DEFAULT NULL,
      ADD COLUMN handled_at DATETIME DEFAULT NULL,
      ADD COLUMN handled_by VARCHAR(64) DEFAULT NULL,
      ADD COLUMN handling_note VARCHAR(255) DEFAULT NULL,
      ADD UNIQUE KEY uk_alert_episode (episode_id)');
PREPARE alert_episode FROM @alert_episode_ddl;
EXECUTE alert_episode;
DEALLOCATE PREPARE alert_episode;

CREATE TABLE IF NOT EXISTS `aerator_log` (
    `id` bigint NOT NULL AUTO_INCREMENT,
    `pond_id` bigint NOT NULL DEFAULT '1',
    `action` varchar(8) COLLATE utf8mb4_general_ci NOT NULL,
    `trigger_reason` varchar(128) COLLATE utf8mb4_general_ci DEFAULT NULL,
    `do_value` decimal(5,2) DEFAULT NULL,
    `pond_time` datetime DEFAULT NULL,
    `operator` varchar(64) COLLATE utf8mb4_general_ci DEFAULT NULL,
    `create_time` datetime DEFAULT NULL,
    PRIMARY KEY (`id`),
    KEY `idx_pond_time` (`pond_id`,`pond_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `electricity_price` (
    `id` bigint NOT NULL AUTO_INCREMENT,
    `pond_id` bigint NOT NULL DEFAULT '1',
    `period_type` varchar(16) COLLATE utf8mb4_general_ci NOT NULL,
    `start_hour` int NOT NULL,
    `end_hour` int NOT NULL,
    `price` decimal(6,3) NOT NULL,
    `create_time` datetime DEFAULT NULL,
    `update_time` datetime DEFAULT NULL,
    `is_deleted` tinyint NOT NULL DEFAULT '0',
    PRIMARY KEY (`id`),
    KEY `idx_pond` (`pond_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- ---------------------------------------------------------------------------
-- 电费计价快照。改电价、额定功率或增氧档位时只追加版本，既有账单不被重算。
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `electricity_setting_version` (
    `id` bigint NOT NULL AUTO_INCREMENT,
    `pond_id` bigint NOT NULL,
    `effective_at` datetime NOT NULL COMMENT '鱼塘时间中的计价生效点',
    `power_kw` decimal(7,2) NOT NULL COMMENT '增氧机额定功率',
    `gear` int NOT NULL COMMENT '档位',
    `periods_json` text NOT NULL COMMENT '此版本完整峰平谷电价区间',
    `estimated` tinyint NOT NULL DEFAULT 0 COMMENT '历史参数是否为估算补齐',
    `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '版本写入的现实时间',
    PRIMARY KEY (`id`),
    KEY `idx_electricity_version_pond_time` (`pond_id`, `effective_at`, `id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `operation_log` (
    `id` bigint NOT NULL AUTO_INCREMENT,
    `module` varchar(32) COLLATE utf8mb4_general_ci DEFAULT NULL,
    `action` varchar(32) COLLATE utf8mb4_general_ci DEFAULT NULL,
    `detail` varchar(512) COLLATE utf8mb4_general_ci DEFAULT NULL,
    `operator` varchar(64) COLLATE utf8mb4_general_ci DEFAULT NULL,
    `pond_time` datetime DEFAULT NULL,
    `create_time` datetime DEFAULT NULL,
    PRIMARY KEY (`id`),
    KEY `idx_create_time` (`create_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- pond_config 增加增氧机额定功率。已有库需要补列；新库由调用方建表时一并包含。
-- MySQL 8 不支持 ADD COLUMN IF NOT EXISTS，这里是幂等的条件 DDL。
SET @pond_config_exists = (
    SELECT COUNT(*) FROM information_schema.tables
    WHERE table_schema = DATABASE() AND table_name = 'pond_config'
);
SET @power_column_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'pond_config'
      AND column_name = 'aerator_power_kw'
);
SET @power_ddl = IF(@pond_config_exists > 0 AND @power_column_exists = 0,
    'ALTER TABLE pond_config ADD COLUMN aerator_power_kw DECIMAL(6,2) NOT NULL DEFAULT 1.50 COMMENT ''增氧机额定功率(kW)'' AFTER aerator_rate',
    'SELECT 1');
PREPARE pond_power_stmt FROM @power_ddl;
EXECUTE pond_power_stmt;
DEALLOCATE PREPARE pond_power_stmt;

-- pond_config 增加塘口档案字段（地址、面积、水深、模式、品种、放养、状态）。
SET @pond_address_region_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'pond_config'
      AND column_name = 'address_region'
);
SET @pond_address_region_ddl = IF(@pond_config_exists > 0 AND @pond_address_region_exists = 0,
    'ALTER TABLE pond_config ADD COLUMN address_region VARCHAR(64) DEFAULT NULL COMMENT ''地址（省市区）''',
    'SELECT 1');
PREPARE pond_address_region_stmt FROM @pond_address_region_ddl;
EXECUTE pond_address_region_stmt;
DEALLOCATE PREPARE pond_address_region_stmt;

SET @pond_address_detail_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'pond_config'
      AND column_name = 'address_detail'
);
SET @pond_address_detail_ddl = IF(@pond_config_exists > 0 AND @pond_address_detail_exists = 0,
    'ALTER TABLE pond_config ADD COLUMN address_detail VARCHAR(128) DEFAULT NULL COMMENT ''详细地址''',
    'SELECT 1');
PREPARE pond_address_detail_stmt FROM @pond_address_detail_ddl;
EXECUTE pond_address_detail_stmt;
DEALLOCATE PREPARE pond_address_detail_stmt;

SET @pond_area_mu_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'pond_config'
      AND column_name = 'area_mu'
);
SET @pond_area_mu_ddl = IF(@pond_config_exists > 0 AND @pond_area_mu_exists = 0,
    'ALTER TABLE pond_config ADD COLUMN area_mu DECIMAL(8,2) DEFAULT NULL COMMENT ''水面面积（亩）''',
    'SELECT 1');
PREPARE pond_area_mu_stmt FROM @pond_area_mu_ddl;
EXECUTE pond_area_mu_stmt;
DEALLOCATE PREPARE pond_area_mu_stmt;

SET @pond_avg_depth_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'pond_config'
      AND column_name = 'avg_depth'
);
SET @pond_avg_depth_ddl = IF(@pond_config_exists > 0 AND @pond_avg_depth_exists = 0,
    'ALTER TABLE pond_config ADD COLUMN avg_depth DECIMAL(5,2) DEFAULT NULL COMMENT ''平均水深（米）''',
    'SELECT 1');
PREPARE pond_avg_depth_stmt FROM @pond_avg_depth_ddl;
EXECUTE pond_avg_depth_stmt;
DEALLOCATE PREPARE pond_avg_depth_stmt;

SET @pond_culture_mode_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'pond_config'
      AND column_name = 'culture_mode'
);
SET @pond_culture_mode_ddl = IF(@pond_config_exists > 0 AND @pond_culture_mode_exists = 0,
    'ALTER TABLE pond_config ADD COLUMN culture_mode VARCHAR(16) DEFAULT NULL COMMENT ''养殖模式：土塘/高位池/工厂化/网箱''',
    'SELECT 1');
PREPARE pond_culture_mode_stmt FROM @pond_culture_mode_ddl;
EXECUTE pond_culture_mode_stmt;
DEALLOCATE PREPARE pond_culture_mode_stmt;

SET @pond_water_source_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'pond_config'
      AND column_name = 'water_source'
);
SET @pond_water_source_ddl = IF(@pond_config_exists > 0 AND @pond_water_source_exists = 0,
    'ALTER TABLE pond_config ADD COLUMN water_source VARCHAR(16) DEFAULT NULL COMMENT ''水源：河水/水库/井水/自来水/混合''',
    'SELECT 1');
PREPARE pond_water_source_stmt FROM @pond_water_source_ddl;
EXECUTE pond_water_source_stmt;
DEALLOCATE PREPARE pond_water_source_stmt;

SET @pond_manager_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'pond_config'
      AND column_name = 'manager'
);
SET @pond_manager_ddl = IF(@pond_config_exists > 0 AND @pond_manager_exists = 0,
    'ALTER TABLE pond_config ADD COLUMN manager VARCHAR(32) DEFAULT NULL COMMENT ''责任人''',
    'SELECT 1');
PREPARE pond_manager_stmt FROM @pond_manager_ddl;
EXECUTE pond_manager_stmt;
DEALLOCATE PREPARE pond_manager_stmt;

SET @pond_species_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'pond_config'
      AND column_name = 'species'
);
SET @pond_species_ddl = IF(@pond_config_exists > 0 AND @pond_species_exists = 0,
    'ALTER TABLE pond_config ADD COLUMN species VARCHAR(32) DEFAULT NULL COMMENT ''养殖品种''',
    'SELECT 1');
PREPARE pond_species_stmt FROM @pond_species_ddl;
EXECUTE pond_species_stmt;
DEALLOCATE PREPARE pond_species_stmt;

SET @pond_fry_source_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'pond_config'
      AND column_name = 'fry_source'
);
SET @pond_fry_source_ddl = IF(@pond_config_exists > 0 AND @pond_fry_source_exists = 0,
    'ALTER TABLE pond_config ADD COLUMN fry_source VARCHAR(64) DEFAULT NULL COMMENT ''苗种来源''',
    'SELECT 1');
PREPARE pond_fry_source_stmt FROM @pond_fry_source_ddl;
EXECUTE pond_fry_source_stmt;
DEALLOCATE PREPARE pond_fry_source_stmt;

SET @pond_fry_count_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'pond_config'
      AND column_name = 'fry_count'
);
SET @pond_fry_count_ddl = IF(@pond_config_exists > 0 AND @pond_fry_count_exists = 0,
    'ALTER TABLE pond_config ADD COLUMN fry_count INT DEFAULT NULL COMMENT ''放养数量（尾）''',
    'SELECT 1');
PREPARE pond_fry_count_stmt FROM @pond_fry_count_ddl;
EXECUTE pond_fry_count_stmt;
DEALLOCATE PREPARE pond_fry_count_stmt;

SET @pond_stocking_date_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'pond_config'
      AND column_name = 'stocking_date'
);
SET @pond_stocking_date_ddl = IF(@pond_config_exists > 0 AND @pond_stocking_date_exists = 0,
    'ALTER TABLE pond_config ADD COLUMN stocking_date DATE DEFAULT NULL COMMENT ''放养日期''',
    'SELECT 1');
PREPARE pond_stocking_date_stmt FROM @pond_stocking_date_ddl;
EXECUTE pond_stocking_date_stmt;
DEALLOCATE PREPARE pond_stocking_date_stmt;

SET @pond_status_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'pond_config'
      AND column_name = 'status'
);
SET @pond_status_ddl = IF(@pond_config_exists > 0 AND @pond_status_exists = 0,
    'ALTER TABLE pond_config ADD COLUMN status VARCHAR(12) DEFAULT ''在养'' COMMENT ''状态：在养/停养''',
    'SELECT 1');
PREPARE pond_status_stmt FROM @pond_status_ddl;
EXECUTE pond_status_stmt;
DEALLOCATE PREPARE pond_status_stmt;

-- pond_config 增加归属与生命周期（多用户 + 审批流）
SET @pond_owner_id_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'pond_config'
      AND column_name = 'owner_id'
);
SET @pond_owner_id_ddl = IF(@pond_config_exists > 0 AND @pond_owner_id_exists = 0,
    'ALTER TABLE pond_config ADD COLUMN owner_id BIGINT DEFAULT NULL COMMENT ''归属用户 sys_user.id''',
    'SELECT 1');
PREPARE pond_owner_id_stmt FROM @pond_owner_id_ddl;
EXECUTE pond_owner_id_stmt;
DEALLOCATE PREPARE pond_owner_id_stmt;

SET @pond_lifecycle_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'pond_config'
      AND column_name = 'lifecycle'
);
SET @pond_lifecycle_ddl = IF(@pond_config_exists > 0 AND @pond_lifecycle_exists = 0,
    'ALTER TABLE pond_config ADD COLUMN lifecycle VARCHAR(16) DEFAULT ''active'' COMMENT ''draft/active/dispose_pending/rejected/closed''',
    'SELECT 1');
PREPARE pond_lifecycle_stmt FROM @pond_lifecycle_ddl;
EXECUTE pond_lifecycle_stmt;
DEALLOCATE PREPARE pond_lifecycle_stmt;

-- 已有塘口回填：默认启用，归属第一个用户（没有用户时留空）
UPDATE pond_config SET lifecycle = 'active' WHERE lifecycle IS NULL OR lifecycle = '';
UPDATE pond_config SET owner_id = (SELECT id FROM sys_user ORDER BY id LIMIT 1)
 WHERE owner_id IS NULL;

-- 审批单据：建塘 / 弃置共用
CREATE TABLE IF NOT EXISTS pond_apply (
    id BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',
    pond_id BIGINT NOT NULL COMMENT '塘口ID',
    apply_type VARCHAR(16) NOT NULL COMMENT 'create/dispose',
    status VARCHAR(16) NOT NULL DEFAULT 'pending' COMMENT 'pending/approved/rejected',
    reason VARCHAR(255) DEFAULT NULL COMMENT '申请说明',
    apply_by VARCHAR(64) DEFAULT NULL COMMENT '申请人',
    apply_time DATETIME DEFAULT NULL COMMENT '申请时间',
    review_by VARCHAR(64) DEFAULT NULL COMMENT '审批人',
    review_time DATETIME DEFAULT NULL COMMENT '审批时间',
    review_note VARCHAR(255) DEFAULT NULL COMMENT '审批意见',
    create_time DATETIME DEFAULT NULL,
    update_time DATETIME DEFAULT NULL,
    is_deleted TINYINT DEFAULT 0,
    PRIMARY KEY (id),
    KEY idx_apply_status (status, apply_type),
    KEY idx_apply_pond (pond_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='塘口审批单据';



-- 历史采样表：记录溶氧、水温和增氧机状态；新库直接创建，已有库只补索引。
CREATE TABLE IF NOT EXISTS do_sample (
    id BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',
    pond_id BIGINT NOT NULL COMMENT '鱼塘 ID',
    pond_time DATETIME NOT NULL COMMENT '鱼塘时间',
    do_value DECIMAL(6, 2) DEFAULT NULL COMMENT '溶氧 mg/L',
    temperature DECIMAL(6, 2) DEFAULT NULL COMMENT '水温 ℃',
    ph_value DECIMAL(5, 2) DEFAULT NULL COMMENT 'pH',
    ammonia DECIMAL(6, 3) DEFAULT NULL COMMENT '氨氮 mg/L',
    aerator_on TINYINT(1) NOT NULL DEFAULT 0 COMMENT '增氧机是否运行',
    create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_do_sample_pond_time (pond_id, pond_time)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = '溶氧采样历史';

-- 已有 do_sample 表时，上面的 CREATE 不会补索引，这里幂等补一次。
SET @do_sample_exists = (
    SELECT COUNT(*) FROM information_schema.tables
    WHERE table_schema = DATABASE() AND table_name = 'do_sample'
);
SET @do_sample_index_exists = (
    SELECT COUNT(*) FROM information_schema.statistics
    WHERE table_schema = DATABASE() AND table_name = 'do_sample'
      AND index_name = 'idx_do_sample_pond_time'
);
SET @do_sample_index_ddl = IF(@do_sample_exists > 0 AND @do_sample_index_exists = 0,
    'ALTER TABLE do_sample ADD INDEX idx_do_sample_pond_time (pond_id, pond_time)',
    'SELECT 1');
PREPARE do_sample_index_stmt FROM @do_sample_index_ddl;
EXECUTE do_sample_index_stmt;
DEALLOCATE PREPARE do_sample_index_stmt;

-- 已有 do_sample 表补 pH 列。
SET @do_sample_ph_column_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'do_sample'
      AND column_name = 'ph_value'
);
SET @do_sample_ph_ddl = IF(@do_sample_exists > 0 AND @do_sample_ph_column_exists = 0,
    'ALTER TABLE do_sample ADD COLUMN ph_value DECIMAL(5,2) DEFAULT NULL COMMENT ''pH'' AFTER temperature',
    'SELECT 1');
PREPARE do_sample_ph_stmt FROM @do_sample_ph_ddl;
EXECUTE do_sample_ph_stmt;
DEALLOCATE PREPARE do_sample_ph_stmt;

-- 已有 do_sample 表补水质量列（氨氮 / 亚硝酸盐 / 浊度 / 盐度）。
SET @do_sample_ammonia_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'do_sample' AND column_name = 'ammonia'
);
SET @do_sample_ammonia_ddl = IF(@do_sample_exists > 0 AND @do_sample_ammonia_exists = 0,
    'ALTER TABLE do_sample ADD COLUMN ammonia DECIMAL(6,3) DEFAULT NULL COMMENT ''氨氮 mg/L'' AFTER ph_value',
    'SELECT 1');
PREPARE do_sample_ammonia_stmt FROM @do_sample_ammonia_ddl;
EXECUTE do_sample_ammonia_stmt;
DEALLOCATE PREPARE do_sample_ammonia_stmt;

-- 平台级配置（键值对）
CREATE TABLE IF NOT EXISTS sys_config (
    id BIGINT NOT NULL AUTO_INCREMENT,
    config_key VARCHAR(64) NOT NULL COMMENT '配置键',
    config_value VARCHAR(255) DEFAULT NULL COMMENT '配置值',
    remark VARCHAR(255) DEFAULT NULL COMMENT '说明',
    create_time DATETIME DEFAULT NULL,
    update_time DATETIME DEFAULT NULL,
    is_deleted TINYINT DEFAULT 0,
    PRIMARY KEY (id),
    UNIQUE KEY uk_config_key (config_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='平台配置';

INSERT INTO sys_config (config_key, config_value, remark)
SELECT 'registration.enabled', 'true', '是否开放养殖户自助注册'
WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'registration.enabled');

INSERT INTO sys_config (config_key, config_value, remark)
SELECT 'history.retention.days', '31', '历史采样保留天数'
WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'history.retention.days');

-- 平台公告
CREATE TABLE IF NOT EXISTS sys_notice (
    id BIGINT NOT NULL AUTO_INCREMENT,
    title VARCHAR(128) NOT NULL COMMENT '标题',
    content VARCHAR(500) DEFAULT NULL COMMENT '正文',
    level VARCHAR(16) DEFAULT 'info' COMMENT 'info/warn',
    published TINYINT DEFAULT 1 COMMENT '1 发布 0 下架',
    publish_by VARCHAR(64) DEFAULT NULL COMMENT '发布人',
    publish_time DATETIME DEFAULT NULL COMMENT '发布时间',
    create_time DATETIME DEFAULT NULL,
    update_time DATETIME DEFAULT NULL,
    is_deleted TINYINT DEFAULT 0,
    PRIMARY KEY (id),
    KEY idx_notice_published (published, publish_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='平台公告';

-- 塘口地区拆分：管理端按城市 / 县区筛选。已有库补列；新库由调用方建表时一并包含。
SET @pond_address_city_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'pond_config'
      AND column_name = 'address_city'
);
SET @pond_address_city_ddl = IF(@pond_config_exists > 0 AND @pond_address_city_exists = 0,
    'ALTER TABLE pond_config ADD COLUMN address_city VARCHAR(32) DEFAULT NULL',
    'SELECT 1');
PREPARE pond_address_city_stmt FROM @pond_address_city_ddl;
EXECUTE pond_address_city_stmt;
DEALLOCATE PREPARE pond_address_city_stmt;

SET @pond_address_county_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'pond_config'
      AND column_name = 'address_county'
);
SET @pond_address_county_ddl = IF(@pond_config_exists > 0 AND @pond_address_county_exists = 0,
    'ALTER TABLE pond_config ADD COLUMN address_county VARCHAR(32) DEFAULT NULL',
    'SELECT 1');
PREPARE pond_address_county_stmt FROM @pond_address_county_ddl;
EXECUTE pond_address_county_stmt;
DEALLOCATE PREPARE pond_address_county_stmt;

SET @pond_region_index_exists = (
    SELECT COUNT(*) FROM information_schema.statistics
    WHERE table_schema = DATABASE() AND table_name = 'pond_config'
      AND index_name = 'idx_pond_region'
);
SET @pond_region_index_ddl = IF(@pond_config_exists > 0 AND @pond_region_index_exists = 0,
    'ALTER TABLE pond_config ADD INDEX idx_pond_region (address_city, address_county)',
    'SELECT 1');
PREPARE pond_region_index_stmt FROM @pond_region_index_ddl;
EXECUTE pond_region_index_stmt;
DEALLOCATE PREPARE pond_region_index_stmt;

-- ---------------------------------------------------------------
-- sys_user 增加实名认证字段（姓名 / 身份证 / 手机 / 认证时间 / 演示账号标记）
-- 演示环境：身份证号明文保存，未做加密；真实上线应改为加密或仅存哈希。
-- ---------------------------------------------------------------
SET @su_real_name = (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'sys_user' AND column_name = 'real_name');
SET @su_real_name_ddl = IF(@su_real_name = 0,
    'ALTER TABLE sys_user ADD COLUMN real_name VARCHAR(32) DEFAULT NULL COMMENT ''真实姓名'' AFTER display_name',
    'SELECT 1');
PREPARE su1 FROM @su_real_name_ddl; EXECUTE su1; DEALLOCATE PREPARE su1;

SET @su_id_card = (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'sys_user' AND column_name = 'id_card');
SET @su_id_card_ddl = IF(@su_id_card = 0,
    'ALTER TABLE sys_user ADD COLUMN id_card VARCHAR(18) DEFAULT NULL COMMENT ''身份证号'' AFTER real_name',
    'SELECT 1');
PREPARE su2 FROM @su_id_card_ddl; EXECUTE su2; DEALLOCATE PREPARE su2;

SET @su_phone = (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'sys_user' AND column_name = 'phone');
SET @su_phone_ddl = IF(@su_phone = 0,
    'ALTER TABLE sys_user ADD COLUMN phone VARCHAR(11) DEFAULT NULL COMMENT ''手机号'' AFTER id_card',
    'SELECT 1');
PREPARE su3 FROM @su_phone_ddl; EXECUTE su3; DEALLOCATE PREPARE su3;

SET @su_verified = (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'sys_user' AND column_name = 'verified_at');
SET @su_verified_ddl = IF(@su_verified = 0,
    'ALTER TABLE sys_user ADD COLUMN verified_at DATETIME DEFAULT NULL COMMENT ''实名认证时间'' AFTER phone',
    'SELECT 1');
PREPARE su4 FROM @su_verified_ddl; EXECUTE su4; DEALLOCATE PREPARE su4;

SET @su_demo = (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'sys_user' AND column_name = 'is_demo');
SET @su_demo_ddl = IF(@su_demo = 0,
    'ALTER TABLE sys_user ADD COLUMN is_demo TINYINT NOT NULL DEFAULT 0 COMMENT ''1 演示/测试账号（合成身份）'' AFTER verified_at',
    'SELECT 1');
PREPARE su5 FROM @su_demo_ddl; EXECUTE su5; DEALLOCATE PREPARE su5;

-- 存量账号补占位实名，只执行一次，避免后续新注册用户被自动“实名”
SET @real_name_backfill_done = (
    SELECT COUNT(*) FROM sys_config WHERE config_key = 'migration.real_name_backfill'
);
SET @real_name_backfill_sql = IF(@real_name_backfill_done = 0,
    'UPDATE sys_user
     SET real_name = COALESCE(NULLIF(real_name, ''''), display_name, username),
         id_card = COALESCE(id_card, ''360121199001010001''),
         phone = COALESCE(phone, ''13900000001''),
         verified_at = COALESCE(verified_at, NOW())
     WHERE role <> ''admin'' AND verified_at IS NULL',
    'SELECT 1');
PREPARE su6 FROM @real_name_backfill_sql; EXECUTE su6; DEALLOCATE PREPARE su6;

INSERT INTO sys_config (config_key, config_value, remark)
SELECT 'migration.real_name_backfill', '1', '存量账号实名占位已执行'
WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'migration.real_name_backfill');
