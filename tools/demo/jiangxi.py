"""江西本地演示库专用。先停应用并冷备，默认只预览，--apply 才重建模拟记录。"""
import argparse
import json
import math
import os
import random
from datetime import timedelta
from pathlib import Path

import pymysql

ROOT = Path(__file__).resolve().parents[2]
GEO = ROOT / 'frontend/src/assets/geo'
CITIES = {p['properties']['adcode']: p['properties']['name'] for p in
          json.loads((GEO/'jiangxi.json').read_text(encoding='utf8'))['features']}
DISTRICTS = json.loads((GEO/'region-index.json').read_text(encoding='utf8'))
TARIFF = [('valley', 0, 7, .38), ('peak', 7, 11, 1.12), ('flat', 11, 18, .72),
          ('peak', 18, 22, 1.12), ('valley', 22, 24, .38)]


def competition(pid, now):
    # 按分钟积分，最近一天保留逐分钟点，前六天每五分钟及动作、告警边界保留。
    base, amplitude, production, demand, rate, low, high = (
        (20.6, 1.45, .90, .146, 1.36, 4.8, 6.3) if pid == 105 else
        (21.5, 1.12, .73, .195, 1.75, 5.2, 6.7))
    rng = random.Random(pid)
    oxygen, on = (6.83 if pid == 105 else 5.87), False
    samples, actions, alerts = [], [], []
    event = None
    for k in range(-7*1440, 1):
        t = now + timedelta(minutes=k)
        hour = t.hour + t.minute/60
        light = max(0, math.sin(math.pi*(hour-6)/12))
        temp = base + amplitude*math.cos(math.pi*(hour-15)/12) + .28*math.sin(k/890)
        sat = 14.652-.41022*temp+.007991*temp**2-.000077774*temp**3
        deficit = max(0, 1-oxygen/sat)
        feed = sum(math.exp(-((hour-h)/1.45)**2) for h in (9, 16))
        cloud = .64 + .32*math.cos(k/612)
        oxygen += ((production*light*cloud + rate*on)*deficit -
                   demand*2**((temp-20)/10)*(1+.23*feed))/60 + rng.gauss(0, .003)
        value = round(oxygen, 2)
        changed = (not on and value < low) or (on and value > high)
        if changed:
            on = not on
            actions.append((pid, 'on' if on else 'off', f'自动增氧 · {"低于" if on else "高于"} {low if on else high} mg/L', value, t, 'system', t))
        boundary = False
        if value < low and event is None:
            event = (t, value)
            boundary = True
        elif event and value >= low:
            alerts.append((pid, *event, t, value, low))
            event = None
            boundary = True
        if k >= -1440 or k % 5 == 0 or changed or boundary:
            ph = 7.48 + .24*light + .085*(oxygen-6) + .014*math.sin(k/51)
            ammonia = (.213 if pid == 105 else .346) + .051*feed + .029*(6-oxygen) + .014*math.cos(k/87)
            samples.append((pid, t, value, round(temp, 2), round(ph, 2), round(ammonia, 3), on, t))
    if event:
        alerts.append((pid, *event, None, None, low))
    return (base, amplitude, production, demand, rate, low, high), samples, actions, alerts


def populate(c, now):
    for pid in (105, 106):
        params, samples, actions, alerts = competition(pid, now)
        low, high = params[-2:]
        c.execute('UPDATE pond_config SET base_temperature=%s,daily_amplitude=%s,produce_coefficient=%s,consume_coefficient=%s,aerator_rate=%s WHERE id=%s', (*params[:5],pid))
        c.executemany('INSERT INTO aerator_log(pond_id,action,trigger_reason,do_value,pond_time,operator,create_time) VALUES(%s,%s,%s,%s,%s,%s,%s)',actions)
        for _, t, value, end, recovered, threshold in alerts:
            handled = end + timedelta(minutes=5) if end and end+timedelta(minutes=5)<=now else None
            c.execute("""INSERT INTO alert(pond_id,alert_type,level,status,message,do_value,pond_time,create_time,episode_id,trigger_value,
                recovered_pond_time,recovered_value,recovery_seconds,handled_at,handled_by,handling_note)
                VALUES(%s,'do_on_threshold','warn',%s,%s,%s,%s,%s,UUID(),%s,%s,%s,%s,%s,%s,%s)""",
                (pid,'recovered' if end else 'pending',f'溶氧 {value:.2f} mg/L 低于开机阈值 {threshold} mg/L，自动增氧已启动',value,t,t,value,end,recovered,
                 int((end-t).total_seconds()) if end else None,handled,'lijianguo' if handled else None,'复核机组出水及探头读数，继续增氧至关机阈值。' if handled else None))
        c.executemany('INSERT INTO do_sample(pond_id,pond_time,do_value,temperature,ph_value,ammonia,aerator_on,create_time) VALUES(%s,%s,%s,%s,%s,%s,%s,%s)',samples)
        c.execute('INSERT INTO sim_setting(pond_id) SELECT %s WHERE NOT EXISTS(SELECT 1 FROM sim_setting WHERE pond_id=%s)',(pid,pid))
        c.execute('UPDATE sim_setting SET step_seconds=1,sample_interval_sec=60,safety_veto_enabled=1 WHERE pond_id=%s',(pid,))
        c.execute('INSERT INTO aerator_strategy(pond_id) SELECT %s WHERE NOT EXISTS(SELECT 1 FROM aerator_strategy WHERE pond_id=%s)',(pid,pid))
        c.execute("UPDATE aerator_strategy SET mode='auto',on_threshold=%s,off_threshold=%s,safety_floor=3,predict_minutes=0,manual_on=0 WHERE pond_id=%s",(low,high,pid))
        c.execute('SELECT count(*) FROM electricity_price WHERE pond_id=%s AND is_deleted=0',(pid,))
        if not c.fetchone()[0]:
            c.executemany('INSERT INTO electricity_price(pond_id,period_type,start_hour,end_hour,price) VALUES(%s,%s,%s,%s,%s)',[(pid,*row) for row in TARIFF])



def main():
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--apply', action='store_true', help='仅刷新两口比赛塘的仿真历史和参数')
    mode.add_argument('--deduplicate', action='store_true', help='仅去除采样副本，保留最早记录')
    args = parser.parse_args()
    with pymysql.connect(host='127.0.0.1',user='root',password=os.environ['DB_PASSWORD'],database='fishpond',charset='utf8mb4') as db, db.cursor() as c:
        c.execute('SELECT @@datadir,NOW()')
        data, now = c.fetchone()
        now = now.replace(second=0,microsecond=0)
        c.execute("SELECT id,pond_name FROM pond_config WHERE id IN (105,106) AND owner_id=18 AND lifecycle='active' ORDER BY id")
        if Path(data).resolve()!=Path('D:/mysql-data') or c.fetchall()!=((105,'李家塘·草鱼主养'),(106,'北岸塘·黄颡鱼精养')):
            raise RuntimeError('非指定本地演示库')
        c.execute("SELECT id,pond_name FROM pond_config WHERE id=107 AND owner_id=18")
        if c.fetchall()!=((107,'三角塘·小龙虾生态塘'),):
            raise RuntimeError('缺少保留的第三口塘口演示数据')
        c.execute("SELECT count(*) FROM pond_config p JOIN sys_user u ON u.id=p.owner_id WHERE p.id>108 AND (u.username NOT LIKE 'jx_demo_36%' OR u.is_demo=0)")
        if c.fetchone()[0]:
            raise RuntimeError('有新的业务塘，请先检查')
        c.execute('SELECT count(*) FROM pond_config')
        pond_total = c.fetchone()[0]
        c.execute('SELECT count(*) FROM do_sample')
        sample_total = c.fetchone()[0]
        c.execute('SELECT count(*) FROM aerator_log')
        action_total = c.fetchone()[0]
        c.execute('SELECT count(*) FROM alert')
        alert_total = c.fetchone()[0]
        c.execute('SELECT count(*) FROM operation_log')
        audit_total = c.fetchone()[0]
        c.execute("SELECT address_city,address_county,count(*) FROM pond_config WHERE lifecycle='active' GROUP BY 1,2")
        regions = c.fetchall()
        numbers = [count for _, _, count in regions]
        print(f'塘档 {pond_total} · 区县 {len(regions)} · 每区 {min(numbers,default=0)}–{max(numbers,default=0)} 口')
        print(f'实有记录 · do_sample {sample_total} · aerator_log {action_total} · alert {alert_total} · operation_log {audit_total}')
        for pid in (105,106):
            _, samples, actions, alerts = competition(pid,now)
            print(f'竞赛塘 {pid} · 将生成样本 {len(samples)} · 动作 {len(actions)} · 告警 {len(alerts)} · 当前 DO {samples[-1][2]:.2f}')
        keys = 'pond_id,pond_time,do_value,temperature,ph_value,ammonia,aerator_on'
        c.execute(f'SELECT count(*) FROM (SELECT DISTINCT {keys} FROM do_sample) AS distinct_samples')
        unique = c.fetchone()[0]
        print(f'重复采样 {sample_total - unique} · 保留 {unique}')
        if not (args.apply or args.deduplicate):
            return
        expected = {(CITIES[d['parent']['adcode']], d['name']) for d in DISTRICTS}
        if {(a,b) for a,b,_ in regions} != expected or min(numbers) < 20:
            raise RuntimeError('在养塘的地区覆盖不符合预期')
        if args.deduplicate:
            if unique == sample_total:
                return
            c.execute(f"""CREATE TEMPORARY TABLE duplicate_samples (id BIGINT PRIMARY KEY)
                         SELECT id FROM (SELECT id, ROW_NUMBER() OVER (PARTITION BY {keys} ORDER BY id) AS rn
                         FROM do_sample) ranked WHERE rn > 1""")
            c.execute('DELETE s FROM do_sample s JOIN duplicate_samples d ON s.id=d.id')
            if c.rowcount != sample_total - unique:
                raise RuntimeError('去重行数不符，回滚')
            c.execute(f'SELECT count(*) FROM (SELECT DISTINCT {keys} FROM do_sample) AS remaining')
            if c.fetchone()[0] != unique:
                raise RuntimeError('去重校验失败，回滚')
            db.commit()
            c.execute('OPTIMIZE TABLE do_sample')
            print(c.fetchall())
            return
        for table in ('do_sample', 'aerator_log', 'alert'):
            c.execute(f'DELETE FROM {table} WHERE pond_id IN (105,106)')
        populate(c, now)
        db.commit()


if __name__ == '__main__':
    main()
