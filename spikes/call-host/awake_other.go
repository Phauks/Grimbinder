//go:build !windows && !darwin

package main

import "errors"

func keepAwake() (func(), error) { return func() {}, errors.New("not on this system") }
