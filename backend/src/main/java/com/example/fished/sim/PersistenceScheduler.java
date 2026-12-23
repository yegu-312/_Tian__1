package com.example.fished.sim;

import com.example.fished.service.DoSampleService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;

@Slf4j
@Component
public class PersistenceScheduler {
    private final PondManager pondManager;
    private final DoSampleService doSampleService;

    public PersistenceScheduler(PondManager pondManager, DoSampleService doSampleService) {
        this.pondManager = pondManager;
        this.doSampleService = doSampleService;
    }

    @Scheduled(fixedDelay = 60_000, initialDelay = 60_000)
    public void persist() {
        for (Long pondId : pondManager.pondIds()) {
            try {
                persistPond(pondId, pondManager.requireEngine(pondId));
            } catch (Exception e) {
                log.error("鱼塘 #{} 溶氧降采样落库失败（已捕获，定时器继续运行）", pondId, e);
            }
        }
    }

    private void persistPond(Long pondId, SimulationEngine engine) {
        List<DoPoint> fresh = engine.unpersistedSamples();
        if (fresh.isEmpty()) return;
        PondSnapshot anchor = engine.getSnapshot();
        int written = doSampleService.persist(pondId, fresh, anchor);
        DoPoint last = fresh.get(fresh.size() - 1);
        engine.markPersisted(last);
        log.debug("鱼塘 #{} 落库 {} 个点，最新采样 {}", pondId, written, SimAssembler.absoluteTime(anchor, last));
    }
}
