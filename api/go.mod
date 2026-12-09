module personaltrainer/api

go 1.25.0

// Why: CI (setup-go) pins GOTOOLCHAIN=local, and golangci-lint v2.15.0 and
// govulncheck need Go 1.26+. This line makes CI and local runs use the same Go.
toolchain go1.26.12
