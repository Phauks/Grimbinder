package main

import (
	"errors"
	"runtime"

	"golang.org/x/sys/windows"
)

// learn.microsoft.com/windows/win32/api/winbase/nf-winbase-setthreadexecutionstate
func keepAwake() (func(), error) {
	set := windows.NewLazySystemDLL("kernel32.dll").NewProc("SetThreadExecutionState")
	const continuous, system = 0x80000000, 0x00000001
	result, done := make(chan error), make(chan struct{})
	go func() {
		runtime.LockOSThread() // the request belongs to the thread that made it
		if r, _, _ := set.Call(continuous | system); r == 0 {
			result <- errors.New("Windows refused")
		} else {
			result <- nil
		}
		<-done
		set.Call(continuous)
	}()
	return func() { close(done) }, <-result
}
