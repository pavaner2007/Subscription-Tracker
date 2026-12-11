package com.subtrack.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

import java.time.Duration;

@Configuration
public class AgentClientConfig {

    @Bean(name = "agentRestClient")
    public RestClient agentRestClient(
            RestClient.Builder builder,
            @Value("${subtrack.agent.base-url:http://localhost:8000}") String baseUrl,
            @Value("${subtrack.agent.api-key:dev-agent-key}") String apiKey,
            @Value("${subtrack.agent.timeout-ms:15000}") int timeoutMs
    ) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofMillis(timeoutMs));
        requestFactory.setReadTimeout(Duration.ofMillis(timeoutMs));

        return builder
                .baseUrl(baseUrl)
                .requestFactory(requestFactory)
                .defaultHeader("X-Internal-Api-Key", apiKey)
                .build();
    }
}
