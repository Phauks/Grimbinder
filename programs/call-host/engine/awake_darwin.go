package main

import (
	"fmt"
	"os"
	"os/exec"
)

// macOS's own tool, which stops when this program does (-w).
func keepAwake() (func(), error) {
	c := exec.Command("/usr/bin/caffeinate", "-i", "-w", fmt.Sprint(os.Getpid()))
	if err := c.Start(); err != nil {
		return func() {}, err
	}
	return func() { _ = c.Process.Kill() }, nil
}
