package com.subtrack.service;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.concurrent.CompletableFuture;

@Service
@Slf4j
public class EmailNotificationService {

    public static final String STATUS_SENT = "SENT";
    public static final String STATUS_SIMULATED_LOG = "SIMULATED_LOG";
    public static final String STATUS_FAILED = "FAILED";

    private static final DateTimeFormatter DATE_FORMATTER = DateTimeFormatter.ofPattern("dd MMM yyyy");

    private final JavaMailSender mailSender;
    private final boolean mailEnabled;
    private final String fromAddress;

    public EmailNotificationService(
            ObjectProvider<JavaMailSender> mailSenderProvider,
            @Value("${subtrack.notifications.mail-enabled:false}") boolean mailEnabled,
            @Value("${subtrack.notifications.from-address:noreply@subtrack.local}") String fromAddress
    ) {
        this.mailSender = mailSenderProvider.getIfAvailable();
        this.mailEnabled = mailEnabled;
        this.fromAddress = fromAddress;
    }

    @Async("mailTaskExecutor")
    public CompletableFuture<String> sendNotificationEmail(NotificationEmailRequest request) {
        String subject = buildSubject(request);
        String htmlBody = buildEmailHtml(request);

        if (!mailEnabled || mailSender == null) {
            log.info(
                    """
                    [SIMULATED EMAIL] To: {} | Subject: {}
                    {}""",
                    request.recipientEmail(),
                    subject,
                    htmlBody
            );
            return CompletableFuture.completedFuture(STATUS_SIMULATED_LOG);
        }

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, StandardCharsets.UTF_8.name());
            helper.setFrom(fromAddress);
            helper.setTo(request.recipientEmail());
            helper.setSubject(subject);
            helper.setText(htmlBody, true);
            mailSender.send(message);
            log.info("Dispatched {} email to {} for subscription '{}'",
                    request.alertType(), request.recipientEmail(), request.subscriptionName());
            return CompletableFuture.completedFuture(STATUS_SENT);
        } catch (MailException | MessagingException ex) {
            log.error("Failed to send {} email to {} for subscription '{}': {}",
                    request.alertType(), request.recipientEmail(), request.subscriptionName(), ex.getMessage());
            return CompletableFuture.completedFuture(STATUS_FAILED);
        }
    }

    public String buildSubject(NotificationEmailRequest request) {
        String badge = resolveBadgeLabel(request.alertType());
        return "[" + badge + "] " + request.subscriptionName() + " — "
                + request.currency() + " " + request.amount().setScale(2, RoundingMode.HALF_UP)
                + " on " + request.nextBillingDate().format(DATE_FORMATTER);
    }

    public String buildEmailHtml(NotificationEmailRequest request) {
        String badgeLabel = resolveBadgeLabel(request.alertType());
        String badgeColor = resolveBadgeColor(request.alertType());
        String badgeBg = resolveBadgeBackground(request.alertType());

        String safeName = HtmlUtils.htmlEscape(request.recipientName());
        String safeSubName = HtmlUtils.htmlEscape(request.subscriptionName());
        String safeCategory = HtmlUtils.htmlEscape(request.category());
        String safeCurrency = HtmlUtils.htmlEscape(request.currency());
        String formattedAmount = request.amount().setScale(2, RoundingMode.HALF_UP).toPlainString();
        String formattedDate = request.nextBillingDate().format(DATE_FORMATTER);
        String daysText = formatDaysRemaining(request.daysUntilBilling());

        return """
                <!DOCTYPE html>
                <html lang="en">
                <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
                <body style="margin:0;padding:24px;background-color:#f4f6f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
                  <div style="max-width:560px;margin:0 auto;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden;box-shadow:0 4px 12px rgba(17,24,39,0.06);">
                    <div style="padding:20px 24px;background:linear-gradient(135deg,#0f172a,#1e293b);color:#ffffff;">
                      <div style="font-size:13px;letter-spacing:0.08em;text-transform:uppercase;color:#94a3b8;font-weight:600;">Subscription Tracker</div>
                      <div style="margin-top:8px;">
                        <span style="display:inline-block;padding:4px 12px;border-radius:9999px;font-size:12px;font-weight:700;color:%s;background-color:%s;">%s</span>
                      </div>
                    </div>
                    <div style="padding:24px;">
                      <p style="margin:0 0 16px;font-size:15px;line-height:1.5;color:#374151;">Hi %s,</p>
                      <p style="margin:0 0 20px;font-size:15px;line-height:1.5;color:#374151;">
                        Here is an upcoming billing update for your <strong>%s</strong> subscription:
                      </p>
                      <table role="presentation" style="width:100%%;border-collapse:collapse;background-color:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;">
                        <tr>
                          <td style="padding:12px 16px;font-size:13px;color:#6b7280;border-bottom:1px solid #e5e7eb;">Subscription</td>
                          <td style="padding:12px 16px;font-size:14px;font-weight:600;color:#111827;text-align:right;border-bottom:1px solid #e5e7eb;">%s</td>
                        </tr>
                        <tr>
                          <td style="padding:12px 16px;font-size:13px;color:#6b7280;border-bottom:1px solid #e5e7eb;">Category</td>
                          <td style="padding:12px 16px;font-size:14px;color:#111827;text-align:right;border-bottom:1px solid #e5e7eb;">%s</td>
                        </tr>
                        <tr>
                          <td style="padding:12px 16px;font-size:13px;color:#6b7280;border-bottom:1px solid #e5e7eb;">Amount</td>
                          <td style="padding:12px 16px;font-size:15px;font-weight:700;color:#111827;text-align:right;border-bottom:1px solid #e5e7eb;">%s %s</td>
                        </tr>
                        <tr>
                          <td style="padding:12px 16px;font-size:13px;color:#6b7280;border-bottom:1px solid #e5e7eb;">Next Billing Date</td>
                          <td style="padding:12px 16px;font-size:14px;color:#111827;text-align:right;border-bottom:1px solid #e5e7eb;">%s</td>
                        </tr>
                        <tr>
                          <td style="padding:12px 16px;font-size:13px;color:#6b7280;">Time Remaining</td>
                          <td style="padding:12px 16px;font-size:14px;font-weight:600;color:#b45309;text-align:right;">%s</td>
                        </tr>
                      </table>
                      <div style="margin-top:20px;padding:14px 16px;background-color:#eff6ff;border-left:4px solid #2563eb;border-radius:6px;font-size:13px;line-height:1.5;color:#1e3a8a;">
                        Please review this subscription in your Subscription Tracker dashboard if you want to pause, cancel, or adjust auto-renew before <strong>%s</strong>.
                      </div>
                    </div>
                  </div>
                </body>
                </html>
                """.formatted(
                badgeColor,
                badgeBg,
                HtmlUtils.htmlEscape(badgeLabel),
                safeName,
                safeSubName,
                safeSubName,
                safeCategory,
                safeCurrency,
                formattedAmount,
                formattedDate,
                HtmlUtils.htmlEscape(daysText),
                formattedDate
        );
    }

    private String resolveBadgeLabel(String alertType) {
        if ("TRIAL_EXPIRING".equalsIgnoreCase(alertType)) {
            return "Trial Ending Soon";
        }
        if ("AUTO_RENEWED".equalsIgnoreCase(alertType)) {
            return "Auto-Renewed";
        }
        return "Renewal Reminder";
    }

    private String resolveBadgeColor(String alertType) {
        if ("TRIAL_EXPIRING".equalsIgnoreCase(alertType)) {
            return "#991b1b";
        }
        if ("AUTO_RENEWED".equalsIgnoreCase(alertType)) {
            return "#065f46";
        }
        return "#92400e";
    }

    private String resolveBadgeBackground(String alertType) {
        if ("TRIAL_EXPIRING".equalsIgnoreCase(alertType)) {
            return "#fee2e2";
        }
        if ("AUTO_RENEWED".equalsIgnoreCase(alertType)) {
            return "#d1fae5";
        }
        return "#fef3c7";
    }

    private String formatDaysRemaining(long daysUntilBilling) {
        if (daysUntilBilling <= 0) {
            return "Due today";
        }
        if (daysUntilBilling == 1) {
            return "1 day remaining";
        }
        return daysUntilBilling + " days remaining";
    }

    public record NotificationEmailRequest(
            String recipientEmail,
            String recipientName,
            String subscriptionName,
            String category,
            BigDecimal amount,
            String currency,
            LocalDate nextBillingDate,
            long daysUntilBilling,
            String alertType
    ) {
    }
}
