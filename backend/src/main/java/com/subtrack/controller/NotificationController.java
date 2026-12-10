package com.subtrack.controller;

import com.subtrack.dto.NotificationLogResponse;
import com.subtrack.dto.NotificationRunSummaryResponse;
import com.subtrack.dto.UpcomingAlertResponse;
import com.subtrack.service.NotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationService notificationService;

    @GetMapping("/upcoming")
    public ResponseEntity<List<UpcomingAlertResponse>> getUpcomingAlerts() {
        return ResponseEntity.ok(notificationService.getUpcomingAlerts());
    }

    @GetMapping("/logs")
    public ResponseEntity<Page<NotificationLogResponse>> getNotificationLogs(
            @PageableDefault(size = 20, sort = "sentAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return ResponseEntity.ok(notificationService.getNotificationLogs(pageable));
    }

    @PostMapping("/run-check")
    public ResponseEntity<NotificationRunSummaryResponse> runManualCheck(
            @RequestParam(defaultValue = "false") boolean includeRollover
    ) {
        return ResponseEntity.ok(notificationService.runManualCheck(includeRollover));
    }
}
