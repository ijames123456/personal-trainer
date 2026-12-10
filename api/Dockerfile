# Two stages: the first has the Go toolchain, the second only the two binaries.
FROM golang:1.26 AS build
WORKDIR /src
# Modules first: this layer is reused until go.mod or go.sum changes.
COPY go.mod go.sum ./
RUN go mod download
COPY . .
# CGO_ENABLED=0 gives static binaries that need no C library at run time.
RUN CGO_ENABLED=0 go build -trimpath -o /out/ ./cmd/server ./cmd/migrate

# No shell and no package manager: less to attack. Runs as a non-root user.
FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /out/server /out/migrate /
# Inside the container only; compose never publishes this port.
ENV ADDR=0.0.0.0:8080
ENTRYPOINT ["/server"]
