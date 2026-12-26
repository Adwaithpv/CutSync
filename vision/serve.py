"""Tie the lifetime of the optional local photo worker to its Node parent."""
import os
import sys
from threading import Thread
from time import sleep

import uvicorn


def watch_parent(server, parent):
    if sys.platform == 'win32':
        # Windows virtual environments add a launcher process between Node
        # and Python. Watch Node directly using its synchronization handle.
        import ctypes
        from ctypes import wintypes
        kernel = ctypes.WinDLL('kernel32', use_last_error=True)
        kernel.OpenProcess.restype = wintypes.HANDLE
        handle = kernel.OpenProcess(0x00100000, False, parent)
        if handle:
            kernel.WaitForSingleObject(wintypes.HANDLE(handle), wintypes.DWORD(0xffffffff))
            kernel.CloseHandle(wintypes.HANDLE(handle))
    else:
        while os.getppid() == parent:
            sleep(2)
    server.should_exit = True


if __name__ == "__main__":
    server = uvicorn.Server(uvicorn.Config(
        'vision.app:app', host='127.0.0.1', port=int(sys.argv[1]),
        log_level='warning', access_log=False,
    ))
    Thread(target=watch_parent, args=(server, int(sys.argv[2])), daemon=True).start()
    server.run()

