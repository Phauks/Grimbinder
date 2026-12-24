//go:build !linux

package main

func cpuSeconds() float64 { return 0 }
func memMB() int          { return 0 }
