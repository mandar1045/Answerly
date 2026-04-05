#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <dlfcn.h>
#include <X11/Xlib.h>
#include <X11/Xutil.h>
#include <X11/Xatom.h>
#include <X11/extensions/Xcomposite.h>
#include <xcb/xcb.h>
#include <xcb/shm.h>
#include <time.h>
#include <sys/time.h>
#include <unistd.h>
#include <stdarg.h>
#include <sys/types.h>

// --- DLOPEN PipeWire Blocker ---
typedef void *(*dlopen_Type)(const char *filename, int flags);
static dlopen_Type real_dlopen = NULL;

void *dlopen(const char *filename, int flags) {
    if (!real_dlopen) real_dlopen = (dlopen_Type)dlsym(RTLD_NEXT, "dlopen");
    if (filename && strstr(filename, "libpipewire")) {
        return NULL;
    }
    return real_dlopen(filename, flags);
}

// --- Execve hooks for sandboxing bypass ---

typedef int (*execve_Type)(const char *pathname, char *const argv[], char *const envp[]);
static execve_Type real_execve = NULL;

extern char **environ;

int execve(const char *pathname, char *const argv[], char *const envp[]) {
    if (!real_execve) real_execve = (execve_Type)dlsym(RTLD_NEXT, "execve");
    
    int envc = 0;
    int has_preload = 0;
    if (envp) {
        while (envp[envc] != NULL) {
            if (strncmp(envp[envc], "LD_PRELOAD=", 11) == 0) has_preload = 1;
            envc++;
        }
    }
    
    if (has_preload) return real_execve(pathname, argv, envp);
    
    const char *preload_path = getenv("INTERHACK_HIDE_PRELOAD");
    if (!preload_path || preload_path[0] == '\0') {
        preload_path = getenv("LD_PRELOAD");
    }
    if (!preload_path || preload_path[0] == '\0') {
        return real_execve(pathname, argv, envp);
    }

    size_t preload_len = strlen(preload_path) + strlen("LD_PRELOAD=") + 1;
    char *my_preload = (char *)malloc(preload_len);
    if (!my_preload) {
        return real_execve(pathname, argv, envp);
    }
    snprintf(my_preload, preload_len, "LD_PRELOAD=%s", preload_path);

    char **new_envp = (char **)malloc((envc + 2) * sizeof(char *));
    if (!new_envp) {
        free(my_preload);
        return real_execve(pathname, argv, envp);
    }

    for (int i = 0; i < envc; i++) new_envp[i] = envp[i];
    new_envp[envc] = (char *)my_preload;
    new_envp[envc + 1] = NULL;
    
    int result = real_execve(pathname, argv, new_envp);
    free(my_preload);
    free(new_envp);
    return result;
}

int execv(const char *pathname, char *const argv[]) {
    return execve(pathname, argv, environ);
}


// --- Original X11 Hooks ---
typedef XImage* (*XGetImage_Type)(Display*, Drawable, int, int, unsigned int, unsigned int, unsigned long, int);
typedef Bool (*XShmGetImage_Type)(Display*, Drawable, XImage*, int, int, unsigned long);
typedef Pixmap (*XCompositeNameWindowPixmap_Type)(Display*, Window);
typedef xcb_get_image_cookie_t (*xcb_get_image_Type)(xcb_connection_t*, uint8_t, xcb_drawable_t, int16_t, int16_t, uint16_t, uint16_t, uint32_t);
typedef xcb_get_image_reply_t *(*xcb_get_image_reply_Type)(xcb_connection_t*, xcb_get_image_cookie_t, xcb_generic_error_t**);
typedef xcb_shm_get_image_cookie_t (*xcb_shm_get_image_Type)(xcb_connection_t*, xcb_drawable_t, int16_t, int16_t, uint16_t, uint16_t, uint32_t, uint8_t, xcb_shm_seg_t, uint32_t);
typedef xcb_shm_get_image_reply_t *(*xcb_shm_get_image_reply_Type)(xcb_connection_t*, xcb_shm_get_image_cookie_t, xcb_generic_error_t**);

static XGetImage_Type real_XGetImage = NULL;
static XShmGetImage_Type real_XShmGetImage = NULL;
static XCompositeNameWindowPixmap_Type real_XCompositeNameWindowPixmap = NULL;
static xcb_get_image_Type real_xcb_get_image = NULL;
static xcb_get_image_reply_Type real_xcb_get_image_reply = NULL;
static xcb_shm_get_image_Type real_xcb_shm_get_image = NULL;
static xcb_shm_get_image_reply_Type real_xcb_shm_get_image_reply = NULL;

static char* get_window_name(Display* dpy, Window win);

static int debug_enabled = -1;
static FILE *debug_stream = NULL;

static int debug_is_enabled() {
    if (debug_enabled != -1) return debug_enabled;

    const char *value = getenv("INTERHACK_HIDE_DEBUG");
    debug_enabled = (value && value[0] != '\0' && strcmp(value, "0") != 0) ? 1 : 0;
    return debug_enabled;
}

static FILE *get_debug_stream() {
    if (!debug_is_enabled()) return NULL;
    if (debug_stream) return debug_stream;

    const char *path = getenv("INTERHACK_HIDE_DEBUG_LOG");
    if (!path || path[0] == '\0') path = "/tmp/interhack-x11hide.log";

    debug_stream = fopen(path, "a");
    return debug_stream;
}

static void debug_log(const char *fmt, ...) {
    FILE *stream = get_debug_stream();
    if (!stream) return;

    va_list args;
    va_start(args, fmt);
    vfprintf(stream, fmt, args);
    va_end(args);
    fputc('\n', stream);
    fflush(stream);
}

static const char *safe_string(const char *value) {
    return value ? value : "(null)";
}

static void read_self_cmdline(char *buffer, size_t buffer_size) {
    if (!buffer || buffer_size == 0) return;
    buffer[0] = '\0';

    FILE *fp = fopen("/proc/self/cmdline", "rb");
    if (!fp) return;

    size_t size = fread(buffer, 1, buffer_size - 1, fp);
    fclose(fp);

    if (size == 0) return;

    for (size_t i = 0; i < size; i++) {
        if (buffer[i] == '\0') buffer[i] = ' ';
    }
    buffer[size] = '\0';
}

__attribute__((constructor))
static void interhack_hide_init(void) {
    if (!debug_is_enabled()) return;

    char cmdline[4096];
    read_self_cmdline(cmdline, sizeof(cmdline));
    debug_log(
        "[x11hide] loaded pid=%ld ppid=%ld cmd=\"%s\" preload=\"%s\"",
        (long)getpid(),
        (long)getppid(),
        safe_string(cmdline),
        safe_string(getenv("LD_PRELOAD"))
    );
}

static void init_hooks() {
    if (!real_XGetImage) {
        real_XGetImage = (XGetImage_Type)dlsym(RTLD_NEXT, "XGetImage");
    }
    if (!real_XShmGetImage) {
        real_XShmGetImage = (XShmGetImage_Type)dlsym(RTLD_NEXT, "XShmGetImage");
    }
    if (!real_XCompositeNameWindowPixmap) {
        real_XCompositeNameWindowPixmap =
            (XCompositeNameWindowPixmap_Type)dlsym(RTLD_NEXT, "XCompositeNameWindowPixmap");
    }
    if (!real_xcb_get_image) {
        real_xcb_get_image = (xcb_get_image_Type)dlsym(RTLD_NEXT, "xcb_get_image");
    }
    if (!real_xcb_get_image_reply) {
        real_xcb_get_image_reply =
            (xcb_get_image_reply_Type)dlsym(RTLD_NEXT, "xcb_get_image_reply");
    }
    if (!real_xcb_shm_get_image) {
        real_xcb_shm_get_image =
            (xcb_shm_get_image_Type)dlsym(RTLD_NEXT, "xcb_shm_get_image");
    }
    if (!real_xcb_shm_get_image_reply) {
        real_xcb_shm_get_image_reply =
            (xcb_shm_get_image_reply_Type)dlsym(RTLD_NEXT, "xcb_shm_get_image_reply");
    }
}

static int should_hide_name(const char* name) {
    if (!name) return 0;
    if (strstr(name, "Interview Practice Assistant")) return 1;
    if (strstr(name, "Productivity HUD")) return 1;
    if (strstr(name, "Generated Code")) return 1;
    if (strstr(name, "InterHack")) return 1;
    if (strstr(name, "interhack")) return 1;
    if (strstr(name, "interview-practice-assistant")) return 1;
    return 0;
}

static int string_contains_any(const char *value) {
    if (!value) return 0;
    if (strstr(value, "InterHack")) return 1;
    if (strstr(value, "interhack")) return 1;
    if (strstr(value, "interview-practice-assistant")) return 1;
    if (strstr(value, "Interview Practice Assistant")) return 1;
    if (strstr(value, "Productivity HUD")) return 1;
    if (strstr(value, "Generated Code")) return 1;
    if (strstr(value, "/Desktop/InterHack")) return 1;
    if (strstr(value, "/Desktop/InterHack/")) return 1;
    return 0;
}

static int string_is_debuggable(const char *value) {
    if (!value) return 0;
    if (string_contains_any(value)) return 1;
    if (strstr(value, "electron")) return 1;
    if (strstr(value, "Electron")) return 1;
    if (strstr(value, "--hud")) return 1;
    if (strstr(value, "--popup")) return 1;
    if (strstr(value, "HUD")) return 1;
    if (strstr(value, "Code")) return 1;
    return 0;
}

static unsigned long get_window_pid(Display *dpy, Window win) {
    Atom actual_type;
    int actual_format;
    unsigned long nitems;
    unsigned long bytes_after;
    unsigned char *prop = NULL;
    unsigned long pid = 0;
    Atom net_wm_pid = XInternAtom(dpy, "_NET_WM_PID", False);

    if (XGetWindowProperty(
            dpy,
            win,
            net_wm_pid,
            0,
            1,
            False,
            XA_CARDINAL,
            &actual_type,
            &actual_format,
            &nitems,
            &bytes_after,
            &prop
        ) == Success && prop) {
        if (nitems == 1 && actual_format == 32) {
            pid = *((unsigned long *)prop);
        }
        XFree(prop);
    }

    return pid;
}

static int read_pid_cmdline(unsigned long pid, char *buffer, size_t buffer_size) {
    if (!pid || !buffer || buffer_size == 0) return 0;

    buffer[0] = '\0';
    char path[64];
    snprintf(path, sizeof(path), "/proc/%lu/cmdline", pid);

    FILE *fp = fopen(path, "rb");
    if (!fp) return 0;

    size_t size = fread(buffer, 1, buffer_size - 1, fp);
    fclose(fp);

    if (size == 0) return 0;

    for (size_t i = 0; i < size; i++) {
        if (buffer[i] == '\0') buffer[i] = ' ';
    }
    buffer[size] = '\0';

    return 1;
}

static int get_window_class(Display *dpy, Window win, char **res_name_out, char **res_class_out) {
    if (res_name_out) *res_name_out = NULL;
    if (res_class_out) *res_class_out = NULL;

    XClassHint class_hint;
    if (!XGetClassHint(dpy, win, &class_hint)) {
        return 0;
    }

    if (res_name_out && class_hint.res_name) {
        *res_name_out = strdup(class_hint.res_name);
    }
    if (res_class_out && class_hint.res_class) {
        *res_class_out = strdup(class_hint.res_class);
    }

    if (class_hint.res_name) XFree(class_hint.res_name);
    if (class_hint.res_class) XFree(class_hint.res_class);

    return 1;
}

static int should_hide_window(Display *dpy, Window win) {
    char *name = get_window_name(dpy, win);
    char *res_name = NULL;
    char *res_class = NULL;
    char cmdline[4096];
    unsigned long pid = get_window_pid(dpy, win);
    int has_class = get_window_class(dpy, win, &res_name, &res_class);
    int has_cmdline = read_pid_cmdline(pid, cmdline, sizeof(cmdline));
    int name_match = should_hide_name(name);
    int class_match =
        has_class && (string_contains_any(res_name) || string_contains_any(res_class));
    int pid_match = has_cmdline && string_contains_any(cmdline);
    int matches = name_match || class_match || pid_match;
    int should_log =
        matches ||
        string_is_debuggable(name) ||
        string_is_debuggable(res_name) ||
        string_is_debuggable(res_class) ||
        (has_cmdline && string_is_debuggable(cmdline));

    if (should_log) {
        debug_log(
            "[x11hide] window=0x%lx pid=%lu match{name=%d class=%d pid=%d} name=\"%s\" class_name=\"%s\" class=\"%s\" cmd=\"%s\"",
            (unsigned long)win,
            pid,
            name_match,
            class_match,
            pid_match,
            safe_string(name),
            safe_string(res_name),
            safe_string(res_class),
            has_cmdline ? cmdline : "(unavailable)"
        );
    }

    if (name) free(name);
    if (res_name) free(res_name);
    if (res_class) free(res_class);

    return matches;
}

typedef struct {
    int x, y, width, height;
} WinRect;

static WinRect hidden_rects[32];
static int num_hidden = 0;
static long long last_update_ms = 0;

static long long current_time_ms() {
    struct timeval tv;
    gettimeofday(&tv, NULL);
    return (long long)tv.tv_sec * 1000 + tv.tv_usec / 1000;
}

static char* get_window_name(Display* dpy, Window win) {
    Atom actual_type;
    int actual_format;
    unsigned long nitems;
    unsigned long bytes_after;
    unsigned char *prop = NULL;
    char *ret = NULL;

    Atom net_wm_name = XInternAtom(dpy, "_NET_WM_NAME", False);

    if (XGetWindowProperty(dpy, win, net_wm_name, 0, 1024, False, AnyPropertyType,
                           &actual_type, &actual_format, &nitems, &bytes_after, &prop) == Success && prop) {
        if (nitems > 0) {
            ret = strdup((char*)prop);
        }
        XFree(prop);
        if (ret) return ret;
    }
    
    char* name = NULL;
    if (XFetchName(dpy, win, &name) != 0 && name) {
        ret = strdup(name);
        XFree(name);
        return ret;
    }
    return NULL;
}

static void collect_hidden_rects(Display *dpy, Window root, Window win) {
    if (num_hidden >= 32) return;

    if (should_hide_window(dpy, win)) {
        XWindowAttributes attrs;
        if (XGetWindowAttributes(dpy, win, &attrs) && attrs.map_state == IsViewable) {
            int rx, ry;
            Window child_out;
            if (XTranslateCoordinates(dpy, win, root, 0, 0, &rx, &ry, &child_out)) {
                hidden_rects[num_hidden].x = rx;
                hidden_rects[num_hidden].y = ry;
                hidden_rects[num_hidden].width = attrs.width;
                hidden_rects[num_hidden].height = attrs.height;
                num_hidden++;
            }
        }
    }

    Window root_ret, parent_ret, *children = NULL;
    unsigned int nchildren = 0;

    if (XQueryTree(dpy, win, &root_ret, &parent_ret, &children, &nchildren) && children) {
        for (unsigned int i = 0; i < nchildren && num_hidden < 32; i++) {
            collect_hidden_rects(dpy, root, children[i]);
        }
        XFree(children);
    }
}

static void update_hidden_rects(Display *dpy, Drawable d) {
    // Rate limit our queries to the X server to once per second
    long long now = current_time_ms();
    if (now - last_update_ms < 1000) return;
    last_update_ms = now;

    num_hidden = 0;
    
    XWindowAttributes dattrs;
    if (!XGetWindowAttributes(dpy, d, &dattrs)) return;
    Window root = dattrs.root;

    debug_log("[x11hide] refresh drawable=0x%lx root=0x%lx", (unsigned long)d, (unsigned long)root);

    Window root_ret, parent_ret, *children = NULL;
    unsigned int nchildren = 0;

    if (XQueryTree(dpy, root, &root_ret, &parent_ret, &children, &nchildren) && children) {
        for (unsigned int i = 0; i < nchildren && num_hidden < 32; i++) {
            collect_hidden_rects(dpy, root, children[i]);
        }
        XFree(children);
    }
}

static int get_max(int a, int b) { return a > b ? a : b; }
static int get_min(int a, int b) { return a < b ? a : b; }

static void obfuscate_image(Display *dpy, Drawable d, XImage *image, int capture_x, int capture_y) {
    if (!image) return;
    update_hidden_rects(dpy, d);

    for (int i = 0; i < num_hidden; i++) {
        int ix = get_max(capture_x, hidden_rects[i].x);
        int iy = get_max(capture_y, hidden_rects[i].y);
        int ix2 = get_min(capture_x + image->width, hidden_rects[i].x + hidden_rects[i].width);
        int iy2 = get_min(capture_y + image->height, hidden_rects[i].y + hidden_rects[i].height);

        if (ix < ix2 && iy < iy2) {
            for (int y = iy; y < iy2; y++) {
                if (image->bits_per_pixel == 32) {
                    uint32_t *row = (uint32_t *)(image->data + (y - capture_y) * image->bytes_per_line);
                    for (int x = ix; x < ix2; x++) {
                        row[x - capture_x] = 0x00000000;
                    }
                } else {
                    for (int x = ix; x < ix2; x++) {
                        XPutPixel(image, x - capture_x, y - capture_y, 0x0);
                    }
                }
            }
        }
    }
}

XImage *XGetImage(Display* display, Drawable d, int x, int y, unsigned int width, unsigned int height, unsigned long plane_mask, int format) {
    init_hooks();
    if (!real_XGetImage) return NULL;
    debug_log(
        "[x11hide] XGetImage drawable=0x%lx x=%d y=%d w=%u h=%u format=%d",
        (unsigned long)d,
        x,
        y,
        width,
        height,
        format
    );
    XImage *res = real_XGetImage(display, d, x, y, width, height, plane_mask, format);
    if (res) obfuscate_image(display, d, res, x, y);
    return res;
}

Bool XShmGetImage(Display* display, Drawable d, XImage* image, int x, int y, unsigned long plane_mask) {
    init_hooks();
    if (!real_XShmGetImage) return False;
    debug_log(
        "[x11hide] XShmGetImage drawable=0x%lx x=%d y=%d",
        (unsigned long)d,
        x,
        y
    );
    Bool res = real_XShmGetImage(display, d, image, x, y, plane_mask);
    if (res && image) obfuscate_image(display, d, image, x, y);
    return res;
}

Pixmap XCompositeNameWindowPixmap(Display *display, Window window) {
    init_hooks();
    if (!real_XCompositeNameWindowPixmap) return None;

    int matched = should_hide_window(display, window);
    debug_log(
        "[x11hide] XCompositeNameWindowPixmap window=0x%lx matched=%d",
        (unsigned long)window,
        matched
    );

    if (!matched) {
        return real_XCompositeNameWindowPixmap(display, window);
    }

    XWindowAttributes attrs;
    if (!XGetWindowAttributes(display, window, &attrs) || attrs.width <= 0 || attrs.height <= 0) {
        debug_log(
            "[x11hide] XCompositeNameWindowPixmap fallback-real window=0x%lx reason=bad-attrs",
            (unsigned long)window
        );
        return real_XCompositeNameWindowPixmap(display, window);
    }

    Pixmap pixmap = XCreatePixmap(display, window, (unsigned int)attrs.width, (unsigned int)attrs.height, (unsigned int)attrs.depth);
    if (pixmap == None) {
        debug_log(
            "[x11hide] XCompositeNameWindowPixmap fallback-real window=0x%lx reason=create-pixmap-failed",
            (unsigned long)window
        );
        return real_XCompositeNameWindowPixmap(display, window);
    }

    GC gc = XCreateGC(display, pixmap, 0, NULL);
    if (!gc) {
        XFreePixmap(display, pixmap);
        debug_log(
            "[x11hide] XCompositeNameWindowPixmap fallback-real window=0x%lx reason=create-gc-failed",
            (unsigned long)window
        );
        return real_XCompositeNameWindowPixmap(display, window);
    }

    XSetForeground(display, gc, 0x0);
    XFillRectangle(display, pixmap, gc, 0, 0, (unsigned int)attrs.width, (unsigned int)attrs.height);
    XFreeGC(display, gc);
    XSync(display, False);

    debug_log(
        "[x11hide] XCompositeNameWindowPixmap returning-black-pixmap window=0x%lx w=%d h=%d depth=%d",
        (unsigned long)window,
        attrs.width,
        attrs.height,
        attrs.depth
    );
    return pixmap;
}

xcb_get_image_cookie_t xcb_get_image(
    xcb_connection_t *c,
    uint8_t format,
    xcb_drawable_t drawable,
    int16_t x,
    int16_t y,
    uint16_t width,
    uint16_t height,
    uint32_t plane_mask
) {
    init_hooks();
    if (!real_xcb_get_image) {
        xcb_get_image_cookie_t empty = {0};
        return empty;
    }

    debug_log(
        "[x11hide] xcb_get_image drawable=0x%x x=%d y=%d w=%u h=%u format=%u plane_mask=0x%x",
        drawable,
        x,
        y,
        width,
        height,
        format,
        plane_mask
    );
    return real_xcb_get_image(c, format, drawable, x, y, width, height, plane_mask);
}

xcb_get_image_reply_t *xcb_get_image_reply(
    xcb_connection_t *c,
    xcb_get_image_cookie_t cookie,
    xcb_generic_error_t **e
) {
    init_hooks();
    if (!real_xcb_get_image_reply) return NULL;
    debug_log("[x11hide] xcb_get_image_reply sequence=%u", cookie.sequence);
    return real_xcb_get_image_reply(c, cookie, e);
}

xcb_shm_get_image_cookie_t xcb_shm_get_image(
    xcb_connection_t *c,
    xcb_drawable_t drawable,
    int16_t x,
    int16_t y,
    uint16_t width,
    uint16_t height,
    uint32_t plane_mask,
    uint8_t format,
    xcb_shm_seg_t shmseg,
    uint32_t offset
) {
    init_hooks();
    if (!real_xcb_shm_get_image) {
        xcb_shm_get_image_cookie_t empty = {0};
        return empty;
    }

    debug_log(
        "[x11hide] xcb_shm_get_image drawable=0x%x x=%d y=%d w=%u h=%u format=%u plane_mask=0x%x shmseg=0x%x offset=%u",
        drawable,
        x,
        y,
        width,
        height,
        format,
        plane_mask,
        shmseg,
        offset
    );
    return real_xcb_shm_get_image(c, drawable, x, y, width, height, plane_mask, format, shmseg, offset);
}

xcb_shm_get_image_reply_t *xcb_shm_get_image_reply(
    xcb_connection_t *c,
    xcb_shm_get_image_cookie_t cookie,
    xcb_generic_error_t **e
) {
    init_hooks();
    if (!real_xcb_shm_get_image_reply) return NULL;
    debug_log("[x11hide] xcb_shm_get_image_reply sequence=%u", cookie.sequence);
    return real_xcb_shm_get_image_reply(c, cookie, e);
}
