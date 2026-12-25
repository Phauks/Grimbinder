package main

import "os/exec"

// Asks the system's own service (systemd-logind) not to sleep. What it runs is `cat` on a pipe
// from here, so the request ends with this program however it ends.
func keepAwake() (func(), error) {
	c := exec.Command("systemd-inhibit", "--what=idle:sleep", "--who=Game call", "--why=A game's call runs on this computer", "cat")
	hold, err := c.StdinPipe()
	if err == nil {
		err = c.Start()
	}
	if err != nil {
		return func() {}, err
	}
	go func() { _ = c.Wait() }()
	return func() { _ = hold.Close() }, nil
}
