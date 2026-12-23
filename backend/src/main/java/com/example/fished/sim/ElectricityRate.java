package com.example.fished.sim;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/** Immutable electricity settings effective from a pond-time instant. */
public record ElectricityRate(LocalDateTime effectiveAt, BigDecimal powerKw, int gear,
                              List<BigDecimal> hourlyPrices, List<String> hourlyTypes,
                              boolean estimated) {
}
