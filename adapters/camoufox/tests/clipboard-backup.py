"""Test-only Windows clipboard backup. Never serialize clipboard contents."""
import ctypes as c
from ctypes import wintypes as w
import time


class ClipboardBackup:
    def __init__(self):
        self.user=c.WinDLL('user32',use_last_error=True);self.kernel=c.WinDLL('kernel32',use_last_error=True);self.gdi=c.WinDLL('gdi32',use_last_error=True)
        self.user.CreateWindowExW.argtypes=[w.DWORD,w.LPCWSTR,w.LPCWSTR,w.DWORD,c.c_int,c.c_int,c.c_int,c.c_int,w.HWND,w.HMENU,w.HINSTANCE,c.c_void_p];self.user.CreateWindowExW.restype=w.HWND
        self.user.OpenClipboard.argtypes=[w.HWND];self.user.OpenClipboard.restype=w.BOOL
        self.user.GetClipboardData.argtypes=[w.UINT];self.user.GetClipboardData.restype=w.HANDLE
        self.user.SetClipboardData.argtypes=[w.UINT,w.HANDLE];self.user.SetClipboardData.restype=w.HANDLE
        self.user.EnumClipboardFormats.argtypes=[w.UINT];self.user.EnumClipboardFormats.restype=w.UINT
        self.user.CopyImage.argtypes=[w.HANDLE,w.UINT,c.c_int,c.c_int,w.UINT];self.user.CopyImage.restype=w.HANDLE
        self.user.DestroyWindow.argtypes=[w.HWND]
        self.kernel.GlobalSize.argtypes=[w.HGLOBAL];self.kernel.GlobalSize.restype=c.c_size_t
        self.kernel.GlobalLock.argtypes=[w.HGLOBAL];self.kernel.GlobalLock.restype=c.c_void_p
        self.kernel.GlobalUnlock.argtypes=[w.HGLOBAL]
        self.kernel.GlobalAlloc.argtypes=[w.UINT,c.c_size_t];self.kernel.GlobalAlloc.restype=w.HGLOBAL
        self.kernel.GlobalFree.argtypes=[w.HGLOBAL]
        self.gdi.CopyEnhMetaFileW.argtypes=[w.HANDLE,w.LPCWSTR];self.gdi.CopyEnhMetaFileW.restype=w.HANDLE
        self.gdi.DeleteObject.argtypes=[w.HANDLE];self.gdi.DeleteEnhMetaFile.argtypes=[w.HANDLE]
        self.window=self.user.CreateWindowExW(0,'STATIC','Emao Browser clipboard test backup',0,0,0,0,0,None,None,None,None)
        if not self.window:raise RuntimeError('Cannot create hidden clipboard owner')
        self.data=[];self.supported=True
        self.open()
        try:
            fmt=0
            while True:
                fmt=self.user.EnumClipboardFormats(fmt)
                if not fmt:break
                handle=self.user.GetClipboardData(fmt)
                if fmt==2:
                    copied=self.user.CopyImage(handle,0,0,0,0x2000)
                    if not copied:raise RuntimeError('Bitmap backup unavailable')
                    self.data.append((fmt,'bitmap',copied))
                elif fmt==14:
                    copied=self.gdi.CopyEnhMetaFileW(handle,None)
                    if not copied:raise RuntimeError('Metafile backup unavailable')
                    self.data.append((fmt,'metafile',copied))
                elif fmt in (3,9,0x80,0x82,0x83,0x8e):
                    raise RuntimeError('Unsupported clipboard handle format')
                else:
                    size=self.kernel.GlobalSize(handle)
                    if not size or size>64*1024*1024:raise RuntimeError('Clipboard format cannot be backed up safely')
                    pointer=self.kernel.GlobalLock(handle)
                    if not pointer:raise RuntimeError('Clipboard buffer unavailable')
                    try:self.data.append((fmt,'bytes',c.string_at(pointer,size)))
                    finally:self.kernel.GlobalUnlock(handle)
        except RuntimeError:
            self.supported=False
        finally:self.user.CloseClipboard()

    def open(self):
        for _ in range(50):
            if self.user.OpenClipboard(self.window):return
            time.sleep(.02)
        raise RuntimeError('Clipboard is busy')

    def restore(self):
        try:
            if not self.supported:return
            self.open()
            try:
                if not self.user.EmptyClipboard():raise RuntimeError('Cannot restore clipboard')
                for i,(fmt,kind,data) in enumerate(self.data):
                    handle=data
                    if kind=='bytes':
                        handle=self.kernel.GlobalAlloc(2,len(data));pointer=self.kernel.GlobalLock(handle)
                        if not pointer:raise RuntimeError('Cannot allocate clipboard backup')
                        c.memmove(pointer,data,len(data));self.kernel.GlobalUnlock(handle)
                    if not self.user.SetClipboardData(fmt,handle):
                        if kind=='bytes':self.kernel.GlobalFree(handle)
                        raise RuntimeError('Cannot restore clipboard format')
                    if kind!='bytes':self.data[i]=(fmt,kind,None)
            finally:self.user.CloseClipboard()
        finally:
            for _,kind,data in self.data:
                if kind=='bitmap' and data:self.gdi.DeleteObject(data)
                elif kind=='metafile' and data:self.gdi.DeleteEnhMetaFile(data)
            self.user.DestroyWindow(self.window)
