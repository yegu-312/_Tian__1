package com.example.fished.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AlertHandlingDTO(
        @NotBlank(message = "请填写已采取的措施或核实结果")
        @Size(max = 255, message = "处置记录不能超过 255 字") String handlingNote) {
}
