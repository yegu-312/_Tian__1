package com.example.fished.sim;

import java.time.LocalDateTime;

//曲线上一个点
public record DoPoint(long minuteOffset, double doValue,
                      double temperature, boolean aeratorOn,
                      double ph, double ammonia,
                      LocalDateTime pondTime) {
    /** 兼容旧调用：未提供 pH 与氨氮时用默认值。 */
    public DoPoint(long minuteOffset, double doValue, double temperature, boolean aeratorOn) {
        this(minuteOffset, doValue, temperature, aeratorOn, Physics.DEFAULT_PH,
                Physics.DEFAULT_AMMONIA, null);
    }

    public DoPoint(long minuteOffset, double doValue, double temperature, boolean aeratorOn, double ph) {
        this(minuteOffset, doValue, temperature, aeratorOn, ph, Physics.DEFAULT_AMMONIA, null);
    }

    public DoPoint(long minuteOffset, double doValue, double temperature, boolean aeratorOn,
                   double ph, double ammonia) {
        this(minuteOffset, doValue, temperature, aeratorOn, ph, ammonia, null);
    }
}
