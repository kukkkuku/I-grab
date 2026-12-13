"""에뮬레이터에서 앱을 직접 눌러 보고 화면을 남긴다. 실패하면 0이 아닌 값으로 끝난다."""
import os, re, subprocess, sys, time

PKG = "com.kukkkuku.igrab"
OUT = "shots"
os.makedirs(OUT, exist_ok=True)
count = 0
failed = []


def adb(*a, binary=False):
    r = subprocess.run(["adb", *a], capture_output=True, timeout=90)
    return r.stdout if binary else r.stdout.decode("utf8", "replace")


def shot(name):
    global count
    count += 1
    with open(f"{OUT}/{count:02d}-{name}.png", "wb") as f:
        f.write(adb("exec-out", "screencap", "-p", binary=True))


def nodes():
    adb("shell", "rm", "-f", "/sdcard/ui.xml")
    adb("shell", "uiautomator", "dump", "/sdcard/ui.xml")
    x = adb("shell", "cat", "/sdcard/ui.xml")
    out = []
    for m in re.finditer(r"<node [^>]*>", x):
        n = m.group(0)
        g = lambda k: (re.search(rf' {k}="([^"]*)"', n) or [None, ""])[1]
        b = list(map(int, re.findall(r"\d+", g("bounds"))))
        if len(b) == 4:
            out.append((g("text"), g("content-desc"), b))
    return out


def find(label, wait=20, exact=True):
    end = time.time() + wait
    while True:
        for t, d, b in nodes():
            if any((v == label) if exact else (label in v) for v in (t, d)):
                return ((b[0] + b[2]) // 2, (b[1] + b[3]) // 2)
        if time.time() > end:
            return None
        time.sleep(1)


def tap(x, y, hold=0):
    if hold:
        adb("shell", "input", "swipe", *map(str, (x, y, x, y, hold)))
    else:
        adb("shell", "input", "tap", str(x), str(y))
    time.sleep(1.2)


def press(label, hold=0, **k):
    p = find(label, **k)
    if not p:
        fail(f"「{label}」 없음")
        return False
    tap(*p, hold=hold)
    return True


def expect(label, what, **k):
    ok = find(label, **k) is not None
    print(("PASS " if ok else "FAIL ") + what, flush=True)
    if not ok:
        fail(what)
    return ok


def fail(what):
    failed.append(what)
    print("FAIL", what, flush=True)
    shot("fail")


def swipe(x1, y1, x2, y2, ms=300):
    adb("shell", "input", "swipe", *map(str, (x1, y1, x2, y2, ms)))
    time.sleep(1.2)


def files(path):
    return [f for f in adb("shell", "ls", path).split() if f.endswith(".jpg")]


w, h = map(int, re.findall(r"(\d+)x(\d+)", adb("shell", "wm", "size"))[-1])
adb("logcat", "-c")
adb("shell", "monkey", "-p", PKG, "-c", "android.intent.category.LAUNCHER", "1")
expect("새 스크랩북", "첫 화면", exact=False, wait=60)
shot("shelf-empty")

# 링크로 열기
press("사이트")
shot("sites")
press("주소를 넣으세요")
adb("shell", "input", "text", "https://ko.m.wikipedia.org/wiki/IPhone")
press("열기")
expect("담기 도구", "사이트 열림")
time.sleep(15)
shot("site-phone")

# 꾹 눌러 담기
for _ in range(2):
    swipe(w // 2, int(h * .7), w // 2, int(h * .5), 800)
time.sleep(5)
shot("site-scrolled")


def picture(nth=0):
    """화면에 보이는 그림의 가운데"""
    out = subprocess.run(["adb", "shell", "uiautomator", "dump", "/sdcard/ui.xml"], capture_output=True, timeout=90)
    x = adb("shell", "cat", "/sdcard/ui.xml")
    found = []
    for m in re.finditer(r'<node [^>]*class="android.widget.Image"[^>]*>', x):
        b = list(map(int, re.findall(r"\d+", re.search(r'bounds="([^"]*)"', m.group(0))[1])))
        if b[2] - b[0] > w * .2 and b[3] - b[1] > 150 and b[1] > h * .2 and b[3] < h * .95:
            found.append(((b[0] + b[2]) // 2, (b[1] + b[3]) // 2))
    print("그림", found, flush=True)
    return found[nth] if len(found) > nth else None


def seek(skip=False):
    """그림이 보일 때까지 내려서 그 가운데를 돌려준다"""
    if skip:
        swipe(w // 2, int(h * .8), w // 2, int(h * .3), 800)
    for _ in range(12):
        p = picture()
        if p:
            return p
        swipe(w // 2, int(h * .7), w // 2, int(h * .45), 800)
        time.sleep(2)
    # 둘째 그림이 없는 페이지면 아래쪽의 작은 그림이라도 눌러 본다
    if not skip:
        fail("그림을 못 찾음")
    return w // 2, h // 2


tap(*seek(), hold=900)
time.sleep(1)
shot("site-longpress")
expect("담은 그림 1장 저장", "꾹 눌러 담기", wait=25)

# 보이는 화면 · 영역 드래그 · 페이지 전체
press("담기 도구")
shot("tools-open")
press("보이는 화면")
expect("담은 그림 2장 저장", "보이는 화면", wait=25)
press("담기 도구")
press("영역 드래그")
swipe(int(w * .15), int(h * .35), int(w * .8), int(h * .65), 900)
expect("담은 그림 3장 저장", "영역 드래그", wait=25)
press("담기 도구")
press("페이지 전체")
expect("담은 그림 4장 저장", "페이지 전체", wait=60)
press("담기 도구")
press("그림 고르기")
time.sleep(1)
tap(*seek(skip=True))
expect("담은 그림 5장 저장", "그림 고르기", wait=25)
shot("picked")
press("담기 끝내기")

# PC 화면
press("PC 화면으로 보기")
expect("휴대폰 화면으로 보기", "폰/PC 전환")
time.sleep(12)
shot("site-pc")

# 저장
press("담은 그림 5장 저장")
time.sleep(1)
shot("save-sheet")
press("5장 저장")
expect("스크랩북", "저장하고 목록으로")
press("스크랩북")
expect("ko.m.wikipedia.org", "새 스크랩북 생김")
shot("shelf")
press("ko.m.wikipedia.org")
time.sleep(2)
shot("flip-cover")
swipe(int(w * .85), int(h * .6), int(w * .15), int(h * .6), 250)
time.sleep(2)
shot("flip-page1")
expect("1 / 5", "넘겨보기")
adb("shell", "input", "motionevent", "DOWN", str(int(w * .85)), str(int(h * .6)))
for k in range(8):
    adb("shell", "input", "motionevent", "MOVE", str(int(w * (.85 - .06 * (k + 1)))), str(int(h * .6)))
shot("flip-turning")
adb("shell", "input", "motionevent", "UP", str(int(w * .35)), str(int(h * .6)))
time.sleep(2)

# 확대 · 크게 보기
press("화면 가득 크게 보기")
time.sleep(2)
shot("viewer")
x, y = w // 2, int(h * .45)
adb("shell", f"input tap {x} {y} & sleep 0.12; input tap {x} {y}")
time.sleep(2)
shot("viewer-zoomed")
press("다운로드")
time.sleep(3)
n = len(files("/sdcard/Pictures/I-grab"))
print(("PASS" if n == 1 else "FAIL"), "한 장 다운로드", n)
if n != 1:
    failed.append("한 장 다운로드")
press("닫기")
press("스크랩북 전체 공유 · 다운로드")
shot("share-menu")
press("전체 갤러리에 다운로드")
time.sleep(5)
n = len(files("/sdcard/Pictures/I-grab"))
print(("PASS" if n == 6 else "FAIL"), "전체 다운로드", n)
if n != 6:
    failed.append("전체 다운로드")
press("스크랩북 전체 공유 · 다운로드")
press("전체 공유 (5장)")
time.sleep(4)
shot("share-sheet")
print("공유 창:", "chooser" in adb("shell", "dumpsys", "activity", "activities").lower())
adb("shell", "input", "keyevent", "4")
time.sleep(1)
press("카드")
shot("cards")

# 카드 메뉴 · 폴더 · 저장하지 않고 나가기
tap(int(w * .25), int(h * .4), hold=900)
expect("다른 스크랩북으로 옮기기", "카드 꾹 누르기 메뉴")
shot("card-menu")
adb("shell", "input", "keyevent", "4")
press("뒤로")
press("새 폴더")
time.sleep(1)
shot("new-folder")
adb("shell", "input", "keyevent", "4")
adb("shell", "input", "keyevent", "4")
time.sleep(1)
press("사이트")
press("주소를 넣으세요")
adb("shell", "input", "text", "https://ko.m.wikipedia.org/wiki/IPad")
press("열기")
time.sleep(12)
press("담기 도구")
press("보이는 화면")
expect("담은 그림 1장 저장", "다시 담기")
press("메뉴")
press("사이트 닫기")
expect("버리고 나가기", "저장하지 않고 나갈 때 묻기")
shot("leaving")
press("버리고 나가기")

# 껐다 켜도 남는지
adb("shell", "am", "force-stop", PKG)
adb("shell", "monkey", "-p", PKG, "-c", "android.intent.category.LAUNCHER", "1")
expect("ko.m.wikipedia.org", "다시 켜도 남아 있음", wait=40)
shot("restarted")

log = adb("logcat", "-d", "-v", "brief")
open(f"{OUT}/log.txt", "w").write("\n".join(l for l in log.splitlines() if re.search(r"AndroidRuntime|IGrab|FATAL|chromium.*Uncaught", l)))
if "FATAL EXCEPTION" in log:
    failed.append("앱이 꺼짐")

try:
    # 핀터레스트 로그인 창
    press("사이트")
    press("주소를 넣으세요")
    adb("shell", "input", "text", "https://www.pinterest.com/ideas/")
    press("열기")
    time.sleep(20)
    shot("pinterest")

    press("PC 화면으로 보기")
    time.sleep(15)
    shot("pinterest-pc")
    press("메뉴")
    shot("site-menu")
    press("사이트 닫기")
    for name in ("Cosmos", "노트폴리오"):
        for _ in range(4):
            if find(name, wait=1):
                break
            swipe(w // 2, int(h * .75), w // 2, int(h * .45), 400)
        press(name, exact=True)
        time.sleep(15)
        shot("site-" + name)
        press("메뉴")
        press("사이트 닫기")

    # Are.na에서 가상 폰이 통째로 꺼진 적이 있어, 꺼지더라도 기록이 남게 하고 크롬과 앱으로 같은 주소를 연다
    rec = subprocess.Popen(["adb", "logcat", "-v", "time"], stdout=open(f"{OUT}/log-arena.txt", "wb"))
    URL = "https://www.are.na/explore"
    adb("shell", "echo 'chrome --disable-fre --no-first-run' > /data/local/tmp/chrome-command-line")
    adb("shell", "am", "set-debug-app", "--persistent", "com.android.chrome")
    adb("shell", "am", "start", "-a", "android.intent.action.VIEW", "-d", URL, "com.android.chrome")
    time.sleep(10)
    if find("No thanks", wait=5):
        press("No thanks")
    for k in range(3):
        time.sleep(8)
        shot(f"arena-chrome-{k}")
    print("크롬:", adb("get-state").strip() or "꺼짐", flush=True)
    adb("shell", "am", "force-stop", "com.android.chrome")
    adb("shell", "monkey", "-p", PKG, "-c", "android.intent.category.LAUNCHER", "1")
    time.sleep(3)
    press("사이트")
    press("주소를 넣으세요")
    adb("shell", "input", "text", URL)
    press("열기")
    for k in range(6):
        time.sleep(4)
        shot(f"arena-app-{k}")
        print("앱:", k, adb("get-state").strip() or "꺼짐", adb("shell", "dumpsys meminfo | grep -E 'Free RAM|igrab|sandboxed' | head -5"), flush=True)
    rec.terminate()
except Exception as e:
    # 무거운 사이트에서 가상 폰이 꺼지는 일이 있다. 앞의 확인은 이미 끝났다
    print("사이트 확인이 중간에 끊김:", e)
try:
    log = adb("logcat", "-d", "-v", "brief")
except Exception:
    log = ""
open(f"{OUT}/log-sites.txt", "w").write("\n".join(l for l in log.splitlines() if re.search(r"AndroidRuntime|IGrab|FATAL|chromium.*Uncaught", l)))
if "FATAL EXCEPTION" in log:
    failed.append("앱이 꺼짐")
print("실패:", failed or "없음")
sys.exit(1 if failed else 0)
