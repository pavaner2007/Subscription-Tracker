package com.subtrack.service;

import com.subtrack.service.EmailNotificationService.NotificationEmailRequest;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Properties;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class EmailNotificationServiceTest {

    @Test
    void rendersResponsiveHtmlWithEscapedContentAndBadges() {
        EmailNotificationService service = new EmailNotificationService(
                emptyProvider(),
                false,
                "noreply@subtrack.local"
        );

        NotificationEmailRequest trialRequest = new NotificationEmailRequest(
                "user@example.com",
                "Aarav",
                "Figma <Pro>",
                "Design & UI",
                new BigDecimal("15.00"),
                "USD",
                LocalDate.of(2026, 12, 12),
                2,
                "TRIAL_EXPIRING"
        );

        String html = service.buildEmailHtml(trialRequest);
        assertThat(html).contains("Trial Ending Soon");
        assertThat(html).contains("Figma &lt;Pro&gt;");
        assertThat(html).contains("Design &amp; UI");
        assertThat(html).contains("USD 15.00");
        assertThat(html).contains("12 Dec 2026");
        assertThat(html).contains("2 days remaining");

        NotificationEmailRequest renewalRequest = new NotificationEmailRequest(
                "user@example.com", "Aarav", "Netflix", "Entertainment",
                new BigDecimal("649.00"), "INR", LocalDate.of(2026, 12, 10), 0, "UPCOMING_RENEWAL"
        );
        assertThat(service.buildEmailHtml(renewalRequest)).contains("Renewal Reminder").contains("Due today");

        NotificationEmailRequest autoRenewedRequest = new NotificationEmailRequest(
                "user@example.com", "Aarav", "Spotify", "Entertainment",
                new BigDecimal("119.00"), "INR", LocalDate.of(2027, 1, 10), 1, "AUTO_RENEWED"
        );
        assertThat(service.buildEmailHtml(autoRenewedRequest)).contains("Auto-Renewed").contains("1 day remaining");
    }

    @Test
    void returnsSimulatedLogWhenMailDisabled() {
        EmailNotificationService service = new EmailNotificationService(
                emptyProvider(),
                false,
                "noreply@subtrack.local"
        );

        String status = service.sendNotificationEmail(sampleRequest()).join();
        assertThat(status).isEqualTo(EmailNotificationService.STATUS_SIMULATED_LOG);
    }

    @Test
    void sendsViaMailSenderAndHandlesMailExceptionGracefully() {
        JavaMailSender mailSender = mock(JavaMailSender.class);
        when(mailSender.createMimeMessage()).thenAnswer(inv -> new MimeMessage(Session.getInstance(new Properties())));
        doNothing().when(mailSender).send(any(MimeMessage.class));

        EmailNotificationService service = new EmailNotificationService(
                providerOf(mailSender),
                true,
                "noreply@subtrack.local"
        );

        assertThat(service.sendNotificationEmail(sampleRequest()).join())
                .isEqualTo(EmailNotificationService.STATUS_SENT);
        verify(mailSender).send(any(MimeMessage.class));

        doThrow(new MailSendException("SMTP down")).when(mailSender).send(any(MimeMessage.class));
        assertThat(service.sendNotificationEmail(sampleRequest()).join())
                .isEqualTo(EmailNotificationService.STATUS_FAILED);
    }

    private NotificationEmailRequest sampleRequest() {
        return new NotificationEmailRequest(
                "user@example.com",
                "Aarav",
                "Netflix",
                "Entertainment",
                new BigDecimal("649.00"),
                "INR",
                LocalDate.now().plusDays(2),
                2,
                "UPCOMING_RENEWAL"
        );
    }

    @SuppressWarnings("unchecked")
    private ObjectProvider<JavaMailSender> emptyProvider() {
        ObjectProvider<JavaMailSender> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(null);
        return provider;
    }

    @SuppressWarnings("unchecked")
    private ObjectProvider<JavaMailSender> providerOf(JavaMailSender sender) {
        ObjectProvider<JavaMailSender> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(sender);
        return provider;
    }
}
