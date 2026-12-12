// Minimal LAN launcher. Only the embedded app is served, never files on disk.
package main

import (
	"bytes"
	_ "embed"
	"fmt"
	"net"
	"net/http"
	"time"
)

//go:embed PianoLens.html
var app []byte

func main() {
	listener, err := net.Listen("tcp4", ":8787")
	if err != nil {
		fmt.Println(err)
		fmt.Scanln()
		return
	}
	fmt.Println("PianoLens  |  Open on this computer: http://localhost:8787/")
	fmt.Println("iPad on the same Wi-Fi: open one of these addresses in Safari")
	ips, _ := net.InterfaceAddrs()
	for _, a := range ips {
		ip, _, err := net.ParseCIDR(a.String())
		if err == nil && ip.To4() != nil && ip.IsPrivate() {
			fmt.Printf("    http://%s:8787/\n", ip)
		}
	}
	fmt.Println("Keep this window open while playing. Press Ctrl+C to stop.")
	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		host, _, _ := net.SplitHostPort(r.RemoteAddr)
		ip := net.ParseIP(host)
		if !(ip.IsLoopback() || ip.IsPrivate()) {
			http.Error(w, "LAN only", 403)
			return
		}
		if r.URL.Path != "/" {
			http.NotFound(w, r)
			return
		}
		if r.Method != "GET" && r.Method != "HEAD" {
			http.Error(w, "GET only", 405)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		http.ServeContent(w, r, "index.html", time.Time{}, bytes.NewReader(app))
	})
	srv := http.Server{Handler: handler, ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 30 * time.Second}
	fmt.Println(srv.Serve(listener))
}
