import os
import sys
import tkinter as tk
from tkinter import scrolledtext, messagebox
import subprocess
import threading
import json

# 確定基準目錄（exe 執行時為 exe 所在位置，腳本執行時為腳本所在位置）
if getattr(sys, 'frozen', False):
    BASE_DIR = os.path.dirname(sys.executable)
else:
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))

CRAWLER_JS = os.path.join(BASE_DIR, 'crawler.js')
CHECKER_JS = os.path.join(BASE_DIR, 'checker.js')

current_process = None

def is_running():
    return current_process is not None and current_process.poll() is None

def append_log(text):
    log_area.after(0, lambda: _append_log_main_thread(text))

def _append_log_main_thread(text):
    log_area.insert(tk.END, text)
    log_area.see(tk.END)

def restore_button(btn_widget):
    btn_widget.after(0, lambda: btn_widget.config(state=tk.NORMAL))

def stop_script():
    global current_process
    if current_process and current_process.poll() is None:
        current_process.terminate()
        append_log("\n>>> 已強制中止\n")
    btn_stop.config(state=tk.DISABLED)

def run_script(command_str, btn_widget):
    global current_process
    btn_widget.config(state=tk.DISABLED)
    btn_stop.config(state=tk.NORMAL)
    append_log(f"\n>>> 執行指令: {command_str}\n")

    def task():
        global current_process
        try:
            current_process = subprocess.Popen(
                command_str,
                cwd=BASE_DIR,           # 確保輸出檔案寫到正確位置
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                encoding='utf-8',
                errors='replace',
                shell=True
            )

            for line in iter(current_process.stdout.readline, ''):
                append_log(line)

            current_process.stdout.close()
            current_process.wait()
            append_log(f">>> 執行完畢 (狀態碼: {current_process.returncode})\n")
        except Exception as e:
            append_log(f"\n系統錯誤: {str(e)}\n")
        finally:
            restore_button(btn_widget)
            btn_stop.after(0, lambda: btn_stop.config(state=tk.DISABLED))

    threading.Thread(target=task, daemon=True).start()

def start_crawler():
    if is_running():
        messagebox.showwarning("提示", "請先等待目前執行中的工作完成，或點擊「■ 中止」。")
        return
    url = url_entry.get().strip()
    if not url:
        messagebox.showerror("錯誤", "請先輸入網址")
        return
    concurrency = crawler_concurrency.get()
    cmd = f'node "{CRAWLER_JS}" {json.dumps(url)} {concurrency}'
    run_script(cmd, btn_crawl)

def start_checker():
    if is_running():
        messagebox.showwarning("提示", "請先等待目前執行中的工作完成，或點擊「■ 中止」。")
        return
    pages_file    = os.path.join(BASE_DIR, 'urls_pages.json')
    resources_file = os.path.join(BASE_DIR, 'urls_resources.json')
    if not os.path.exists(pages_file) and not os.path.exists(resources_file):
        messagebox.showerror("錯誤", "找不到爬蟲結果檔案，請先執行步驟 1「啟動爬蟲」。")
        return
    search_str  = replace_search_entry.get()
    replace_str = replace_replace_entry.get()
    concurrency = checker_concurrency.get()
    cmd = f'node "{CHECKER_JS}" {json.dumps(search_str)} {json.dumps(replace_str)} {concurrency}'
    run_script(cmd, btn_check)

def clear_log():
    log_area.delete(1.0, tk.END)

root = tk.Tk()
root.title("URL 爬蟲與 404 檢測工具")
root.geometry("820x580")
root.configure(padx=10, pady=10)

# 第一行：爬蟲
frame_top = tk.Frame(root)
frame_top.pack(fill=tk.X, pady=(0, 5))

tk.Label(frame_top, text="目標網址: ", font=('微軟正黑體', 11)).pack(side=tk.LEFT)
url_entry = tk.Entry(frame_top, width=38, font=('Arial', 11))
url_entry.insert(0, "https://shiny.com.tw/official/")
url_entry.pack(side=tk.LEFT, padx=5)

tk.Label(frame_top, text="並發:", font=('微軟正黑體', 10)).pack(side=tk.LEFT)
crawler_concurrency = tk.Spinbox(frame_top, from_=1, to=20, width=4, font=('Arial', 10))
crawler_concurrency.delete(0, tk.END)
crawler_concurrency.insert(0, "5")
crawler_concurrency.pack(side=tk.LEFT, padx=(0, 5))

btn_crawl = tk.Button(frame_top, text="1. 啟動爬蟲", bg="#4CAF50", fg="white", font=('微軟正黑體', 10, 'bold'), command=start_crawler)
btn_crawl.pack(side=tk.LEFT, padx=5)

btn_clear = tk.Button(frame_top, text="清除畫面", bg="#f44336", fg="white", font=('微軟正黑體', 10), command=clear_log)
btn_clear.pack(side=tk.RIGHT)

# 第二行：404 檢測
frame_bottom = tk.Frame(root)
frame_bottom.pack(fill=tk.X, pady=(0, 10))

tk.Label(frame_bottom, text="檢測前將網址的:", font=('微軟正黑體', 11)).pack(side=tk.LEFT)
replace_search_entry = tk.Entry(frame_bottom, width=15, font=('Arial', 10))
replace_search_entry.insert(0, "official/")
replace_search_entry.pack(side=tk.LEFT, padx=5)

tk.Label(frame_bottom, text="替換為:", font=('微軟正黑體', 11)).pack(side=tk.LEFT)
replace_replace_entry = tk.Entry(frame_bottom, width=10, font=('Arial', 10))
replace_replace_entry.insert(0, "")
replace_replace_entry.pack(side=tk.LEFT, padx=5)

tk.Label(frame_bottom, text="並發:", font=('微軟正黑體', 10)).pack(side=tk.LEFT)
checker_concurrency = tk.Spinbox(frame_bottom, from_=1, to=50, width=4, font=('Arial', 10))
checker_concurrency.delete(0, tk.END)
checker_concurrency.insert(0, "10")
checker_concurrency.pack(side=tk.LEFT, padx=(0, 5))

btn_check = tk.Button(frame_bottom, text="2. 啟動 404 檢測 (含替換)", bg="#2196F3", fg="white", font=('微軟正黑體', 10, 'bold'), command=start_checker)
btn_check.pack(side=tk.LEFT, padx=5)

btn_stop = tk.Button(frame_bottom, text="■ 中止", bg="#FF5722", fg="white", font=('微軟正黑體', 10, 'bold'), command=stop_script, state=tk.DISABLED)
btn_stop.pack(side=tk.LEFT, padx=5)

# Console 區域
tk.Label(root, text="執行紀錄 (Console):", font=('微軟正黑體', 10, 'bold'), anchor='w').pack(fill=tk.X)

log_area = scrolledtext.ScrolledText(root, wrap=tk.WORD, font=('Consolas', 10), bg="#1e1e1e", fg="#d4d4d4")
log_area.pack(fill=tk.BOTH, expand=True, pady=5)

append_log("歡迎使用爬蟲與 404 檢測工具 GUI。\n")
append_log("使用步驟：\n")
append_log(" 1. 輸入目標網址，點擊「1. 啟動爬蟲」。\n")
append_log("    爬蟲會分別輸出：\n")
append_log("      urls_pages.json/txt     → HTML 頁面網址\n")
append_log("      urls_resources.json/txt → 圖片、CSS、JS 等資源\n")
append_log(" 2. 若要檢查 301 轉向，可設定替換規則。\n")
append_log("    (例如: 將 official/ 替換為空，測試去掉 official/ 後的網址)。\n")
append_log(" 3. 點擊「2. 啟動 404 檢測」，結果分開輸出：\n")
append_log("      404_pages.json/txt      → 頁面 404\n")
append_log("      404_resources.json/txt  → 資源 404\n")
append_log("=========================================================\n\n")

if __name__ == "__main__":
    root.mainloop()
