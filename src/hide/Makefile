CC=gcc
CFLAGS=-Wall -fPIC -O2
LDFLAGS=-shared -ldl -lX11

all: libx11hide.so

libx11hide.so: libx11hide.c
	$(CC) $(CFLAGS) $< -o $@ $(LDFLAGS)

clean:
	rm -f libx11hide.so
