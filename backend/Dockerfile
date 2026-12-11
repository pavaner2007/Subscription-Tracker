# Stage 1: Build Spring Boot executable JAR
FROM maven:3.9-eclipse-temurin-21-alpine AS builder
WORKDIR /app

COPY pom.xml .
RUN mvn dependency:go-offline -B

COPY src ./src
RUN mvn clean package -DskipTests -B

# Stage 2: Minimal JRE runtime
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN apk add --no-cache wget && \
    addgroup -S subtrack && adduser -S subtrack -G subtrack

COPY --from=builder /app/target/*.jar app.jar
RUN chown subtrack:subtrack app.jar

USER subtrack
EXPOSE 8080

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
