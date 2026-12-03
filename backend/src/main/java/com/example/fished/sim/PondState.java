package com.example.fished.sim;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class PondState {

    private LocalDateTime pondTime;
    private double doValue;
    private double temperature;
    private double phValue;
    /** 辅助水质指标，不参与增氧决策，只用于水质检测展示。 */
    private double ammonia;
    private boolean aeratorOn;
    private boolean paused;
    private int speed;

    private long elapsedSeconds;
    private long elapsedMinutes;
    private boolean safetyAlertActive;
    private boolean thresholdAlertActive;
    /** 水温辅助告警的进行中标记；不影响增氧决策。 */
    private boolean temperatureHighAlertActive;
    private boolean temperatureLowAlertActive;
    /** pH 越界与氨氮偏高的进行中标记（辅助指标，不参与增氧决策） */
    private boolean phHighAlertActive;
    private boolean phLowAlertActive;
    private boolean ammoniaAlertActive;

    public PondState(LocalDateTime pondTime,double doValue, double temperature){
        reset(pondTime,doValue,temperature);
    }

    public void advance(LocalDateTime newPondTime,long advanceSeconds){
        this.pondTime = newPondTime;
        this.elapsedSeconds += advanceSeconds;
        this.elapsedMinutes = this.elapsedSeconds / 60;
    }
    public void reset(LocalDateTime startTime,double initialDo, double initialTemperature){
        this.pondTime = startTime;
        this.doValue = initialDo;
        this.temperature = initialTemperature;
        this.phValue = Physics.DEFAULT_PH;
        this.ammonia = Physics.DEFAULT_AMMONIA;
        this.paused = false;
        this.speed = 1;
        this.elapsedSeconds = 0L;
        this.elapsedMinutes = 0L;
        this.thresholdAlertActive = false;
        this.safetyAlertActive = false;
        this.temperatureHighAlertActive = false;
        this.temperatureLowAlertActive = false;
        this.phHighAlertActive = false;
        this.phLowAlertActive = false;
        this.ammoniaAlertActive = false;
        this.aeratorOn = false;
    }
}
