FROM golang:1.23-alpine AS build
WORKDIR /src
RUN apk add --no-cache git build-base linux-headers
COPY worker/go.mod worker/go.sum* ./
RUN go mod download
COPY worker ./
RUN go build -o /out/swarm-worker ./cmd/swarm-worker

FROM alpine:3.21
RUN apk add --no-cache ca-certificates libpcap
COPY --from=build /out/swarm-worker /usr/local/bin/swarm-worker
COPY third_party/masscan /opt/masscan
RUN apk add --no-cache build-base linux-headers git libpcap-dev && \
    make -C /opt/masscan -j"$(nproc)" && \
    cp /opt/masscan/bin/masscan /usr/local/bin/masscan && \
    apk del build-base linux-headers git libpcap-dev
ENV MASSCAN_PATH=/usr/local/bin/masscan
ENTRYPOINT ["swarm-worker"]
