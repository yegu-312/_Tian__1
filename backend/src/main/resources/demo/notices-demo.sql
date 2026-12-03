-- 往期公告本地联调数据（可重复执行：按标题去重）
INSERT INTO sys_notice (title, content, level, published, publish_by, publish_time, create_time, update_time, is_deleted)
SELECT '明日凌晨停氧检修', '明晨 00:00-02:00 对李家塘·草鱼主养增氧机进行例行检修，请提前做好蓄水准备。', 'warn', 1, '系统管理员', DATE_SUB(NOW(), INTERVAL 1 DAY), NOW(), NOW(), 0
WHERE NOT EXISTS (SELECT 1 FROM sys_notice WHERE title = '明日凌晨停氧检修');

INSERT INTO sys_notice (title, content, level, published, publish_by, publish_time, create_time, update_time, is_deleted)
SELECT '高温期溶氧管理提醒', '近期连续高温，请将溶氧安全下限提高至 3.0 mg/L，并关注夜间溶氧变化。', 'warn', 1, '系统管理员', DATE_SUB(NOW(), INTERVAL 3 DAY), NOW(), NOW(), 0
WHERE NOT EXISTS (SELECT 1 FROM sys_notice WHERE title = '高温期溶氧管理提醒');

INSERT INTO sys_notice (title, content, level, published, publish_by, publish_time, create_time, update_time, is_deleted)
SELECT '平台移动端访问说明', '管理端和养殖端均已支持手机浏览器访问，建议使用 Chrome 或 Edge 最新版本。', 'info', 1, '系统管理员', DATE_SUB(NOW(), INTERVAL 5 DAY), NOW(), NOW(), 0
WHERE NOT EXISTS (SELECT 1 FROM sys_notice WHERE title = '平台移动端访问说明');

INSERT INTO sys_notice (title, content, level, published, publish_by, publish_time, create_time, update_time, is_deleted)
SELECT '养殖户实名信息补录', '请尚未补录联系人信息的养殖户在“系统设置-账号信息”中完善资料。', 'info', 1, '系统管理员', DATE_SUB(NOW(), INTERVAL 8 DAY), NOW(), NOW(), 0
WHERE NOT EXISTS (SELECT 1 FROM sys_notice WHERE title = '养殖户实名信息补录');

INSERT INTO sys_notice (title, content, level, published, publish_by, publish_time, create_time, update_time, is_deleted)
SELECT '增氧机远程控制升级完成', '增氧机远程控制已完成升级，手动开启后会自动切换到手动模式，请知悉。', 'info', 1, '系统管理员', DATE_SUB(NOW(), INTERVAL 12 DAY), NOW(), NOW(), 0
WHERE NOT EXISTS (SELECT 1 FROM sys_notice WHERE title = '增氧机远程控制升级完成');

INSERT INTO sys_notice (title, content, level, published, publish_by, publish_time, create_time, update_time, is_deleted)
SELECT '强降雨天气预警', '未来 24 小时有大到暴雨，请检查塘埂和排水口，必要时提前降低水位。', 'warn', 1, '系统管理员', DATE_SUB(NOW(), INTERVAL 18 DAY), NOW(), NOW(), 0
WHERE NOT EXISTS (SELECT 1 FROM sys_notice WHERE title = '强降雨天气预警');

INSERT INTO sys_notice (title, content, level, published, publish_by, publish_time, create_time, update_time, is_deleted)
SELECT '数据大屏区域地图上线', '数据大屏已支持江西省地市、区县两级下钻，欢迎在管理端体验。', 'info', 1, '系统管理员', DATE_SUB(NOW(), INTERVAL 24 DAY), NOW(), NOW(), 0
WHERE NOT EXISTS (SELECT 1 FROM sys_notice WHERE title = '数据大屏区域地图上线');

INSERT INTO sys_notice (title, content, level, published, publish_by, publish_time, create_time, update_time, is_deleted)
SELECT '旧版登录入口下线通知', '旧版登录入口已下线，请统一使用新版登录页进入系统。', 'info', 0, '系统管理员', DATE_SUB(NOW(), INTERVAL 30 DAY), NOW(), NOW(), 0
WHERE NOT EXISTS (SELECT 1 FROM sys_notice WHERE title = '旧版登录入口下线通知');

INSERT INTO sys_notice (title, content, level, published, publish_by, publish_time, create_time, update_time, is_deleted)
SELECT '春节值班安排', '春节期间平台运维值班电话：0791-12345678，紧急问题请优先电话联系。', 'info', 0, '系统管理员', DATE_SUB(NOW(), INTERVAL 45 DAY), NOW(), NOW(), 0
WHERE NOT EXISTS (SELECT 1 FROM sys_notice WHERE title = '春节值班安排');

INSERT INTO sys_notice (title, content, level, published, publish_by, publish_time, create_time, update_time, is_deleted)
SELECT '水质检测频率调整', '自本月起水质检测采样频率调整为每 30 分钟一次，历史数据保留 31 天。', 'info', 0, '系统管理员', DATE_SUB(NOW(), INTERVAL 60 DAY), NOW(), NOW(), 0
WHERE NOT EXISTS (SELECT 1 FROM sys_notice WHERE title = '水质检测频率调整');

INSERT INTO sys_notice (title, content, level, published, publish_by, publish_time, create_time, update_time, is_deleted)
SELECT '鱼塘建档功能上线', '支持录入水面面积、平均水深、养殖模式和苗种信息，管理端可按城市县区筛选。', 'info', 0, '系统管理员', DATE_SUB(NOW(), INTERVAL 90 DAY), NOW(), NOW(), 0
WHERE NOT EXISTS (SELECT 1 FROM sys_notice WHERE title = '鱼塘建档功能上线');

INSERT INTO sys_notice (title, content, level, published, publish_by, publish_time, create_time, update_time, is_deleted)
SELECT '平台试运行公告', '智慧鱼塘平台进入试运行阶段，欢迎各位养殖户反馈使用问题。', 'info', 0, '系统管理员', DATE_SUB(NOW(), INTERVAL 120 DAY), NOW(), NOW(), 0
WHERE NOT EXISTS (SELECT 1 FROM sys_notice WHERE title = '平台试运行公告');
