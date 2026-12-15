package com.example.fished.vision;

import com.example.fished.common.enums.AlertTypeEnum;
import com.example.fished.entity.Alert;
import com.example.fished.mapper.AlertMapper;
import com.example.fished.sim.PondManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class VisionAlertServiceTest {

    private static final long POND_ID = 42L;
    private AlertMapper alertMapper;
    private PondManager pondManager;
    private VisionAlertService service;
    private String sessionId;

    @BeforeEach
    void setUp() {
        alertMapper = mock(AlertMapper.class);
        pondManager = mock(PondManager.class);
        when(pondManager.nameOf(POND_ID)).thenReturn("演示塘");
        service = new VisionAlertService(alertMapper, pondManager);
        sessionId = service.startCameraSession(POND_ID);
    }

    @Test
    void createsCameraAlertAfterTwoConsecutivePersonDetections() {
        assertEquals("confirming", service.cameraPersonDetected(POND_ID, sessionId, 1));
        verifyNoInteractions(alertMapper);

        assertEquals("raised", service.cameraPersonDetected(POND_ID, sessionId, 2));

        ArgumentCaptor<Alert> captor = ArgumentCaptor.forClass(Alert.class);
        verify(alertMapper).insert(captor.capture());
        Alert alert = captor.getValue();
        assertEquals(POND_ID, alert.getPondId());
        assertEquals(AlertTypeEnum.CAMERA_PERSON_DETECTED.getCode(), alert.getAlertType());
        assertEquals("warn", alert.getLevel());
        assertEquals("pending", alert.getStatus());
        assertEquals("演示塘摄像头检测到 2 名人员，请人工核实现场情况", alert.getMessage());
    }

    @Test
    void createsNoAdditionalCameraAlertDuringCooldown() {
        assertEquals("confirming", service.cameraPersonDetected(POND_ID, sessionId, 1));
        assertEquals("raised", service.cameraPersonDetected(POND_ID, sessionId, 1));

        assertEquals("confirming", service.cameraPersonDetected(POND_ID, sessionId, 1));
        assertEquals("cooldown", service.cameraPersonDetected(POND_ID, sessionId, 1));

        verify(alertMapper).insert(any(Alert.class));
    }

    @Test
    void retriesAfterAlertPersistenceFailure() {
        when(alertMapper.insert(any(Alert.class)))
                .thenThrow(new IllegalStateException("database unavailable"))
                .thenReturn(1);

        assertEquals("confirming", service.cameraPersonDetected(POND_ID, sessionId, 1));
        assertThrows(IllegalStateException.class, () -> service.cameraPersonDetected(POND_ID, sessionId, 1));

        assertEquals("raised", service.cameraPersonDetected(POND_ID, sessionId, 1));
        verify(alertMapper, org.mockito.Mockito.times(2)).insert(any(Alert.class));
    }

    @Test
    void resetRequiresTwoFreshConsecutiveDetections() {
        assertEquals("confirming", service.cameraPersonDetected(POND_ID, sessionId, 1));
        service.resetCameraDetections(POND_ID, sessionId);
        sessionId = service.startCameraSession(POND_ID);

        assertEquals("confirming", service.cameraPersonDetected(POND_ID, sessionId, 1));
        verify(alertMapper, never()).insert(any(Alert.class));

        assertEquals("raised", service.cameraPersonDetected(POND_ID, sessionId, 1));
        verify(alertMapper).insert(any(Alert.class));
    }

    @Test
    void detectionStreaksAreIsolatedByCameraSession() {
        String sessionA = sessionId;
        String sessionB = service.startCameraSession(POND_ID);
        assertEquals("expired", service.cameraPersonDetected(POND_ID, sessionA, 1));
        assertEquals("confirming", service.cameraPersonDetected(POND_ID, sessionB, 1));

        assertEquals("raised", service.cameraPersonDetected(POND_ID, sessionB, 1));
        assertEquals("confirming", service.cameraPersonDetected(POND_ID, sessionB, 1));
        assertEquals("cooldown", service.cameraPersonDetected(POND_ID, sessionB, 1));

        verify(alertMapper).insert(any(Alert.class));
    }

    @Test
    void noPersonResetsCurrentSessionStreak() {
        assertEquals("confirming", service.cameraPersonDetected(POND_ID, sessionId, 1));
        assertEquals("none", service.cameraPersonDetected(POND_ID, sessionId, 0));
        assertEquals("confirming", service.cameraPersonDetected(POND_ID, sessionId, 1));
        verify(alertMapper, never()).insert(any(Alert.class));

        assertEquals("raised", service.cameraPersonDetected(POND_ID, sessionId, 1));
        verify(alertMapper).insert(any(Alert.class));
    }
}
