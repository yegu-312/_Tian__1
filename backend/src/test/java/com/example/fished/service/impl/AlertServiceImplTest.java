package com.example.fished.service.impl;

import com.example.fished.entity.Alert;
import com.example.fished.dto.AlertHandlingDTO;
import com.example.fished.common.enums.OperationActionEnum;
import com.example.fished.common.enums.OperationModuleEnum;
import com.example.fished.mapper.PondConfigMapper;
import com.example.fished.service.OperationLogService;
import com.example.fished.service.PondAccessService;
import com.example.fished.sim.event.AlertRecoveredEvent;
import com.example.fished.common.enums.AlertStatusEnum;
import com.example.fished.common.enums.AlertTypeEnum;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class AlertServiceImplTest {

    @Test
    void recoveryClosesLatestOpenEpisodeAndCalculatesDuration() {
        OperationLogService logs = mock(OperationLogService.class);
        PondConfigMapper ponds = mock(PondConfigMapper.class);
        PondAccessService access = mock(PondAccessService.class);
        AlertServiceImpl service = spy(new AlertServiceImpl(logs, ponds, access));
        Alert alert = new Alert();
        alert.setPondId(7L);
        alert.setAlertType(AlertTypeEnum.DO_SAFETY_FLOOR.getCode());
        alert.setStatus(AlertStatusEnum.ACKNOWLEDGED.getCode());
        alert.setPondTime(LocalDateTime.of(2026, 1, 1, 10, 0));
        doReturn(alert).when(service).getOne(any());
        doReturn(true).when(service).updateById(alert);

        service.recover(new AlertRecoveredEvent(7L, alert.getPondTime().plusMinutes(12),
                AlertTypeEnum.DO_SAFETY_FLOOR, 5.26));

        assertEquals(AlertStatusEnum.RECOVERED.getCode(), alert.getStatus());
        assertEquals(12 * 60L, alert.getRecoverySeconds());
        assertEquals("5.26", alert.getRecoveredValue().toPlainString());
        verify(service).updateById(alert);
    }

    @Test
    void handlingStoresOperatorNoteAndWritesAuditLog() {
        OperationLogService logs = mock(OperationLogService.class);
        PondConfigMapper ponds = mock(PondConfigMapper.class);
        PondAccessService access = mock(PondAccessService.class);
        AlertServiceImpl service = spy(new AlertServiceImpl(logs, ponds, access));
        Alert alert = new Alert();
        alert.setId(9L);
        alert.setPondId(3L);
        alert.setMessage("溶氧偏低");
        doReturn(alert).when(service).getById(9L);
        doReturn(true).when(service).updateById(alert);

        service.handle(9L, "farmer", new AlertHandlingDTO("  已开启增氧机  "));

        assertEquals("farmer", alert.getHandledBy());
        assertEquals("已开启增氧机", alert.getHandlingNote());
        verify(access).requireVisible(3L);
        verify(service).updateById(alert);
        verify(logs).record(eq(OperationModuleEnum.ALERT), eq(OperationActionEnum.HANDLE_ALERT), anyString(), eq("farmer"));
    }
}
