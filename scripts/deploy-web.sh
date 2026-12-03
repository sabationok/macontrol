#!/usr/bin/env bash
# Деплой Web UI (Next-сервер) у Vercel-проєкт macontrol: збірка локально, `deploy --prebuilt`.
# Тільки з гілки dev і тільки як Preview (dev-only фаза). Аргумент — stage деплою: `dev` (типово) або `preview`.
# Сервер читає інтерфейс зі сховища, з префікса свого stage (macontrol-dev / macontrol-preview); у кожного stage
# своя стабільна адреса: macontrol-dev.vercel.app і macontrol-preview.vercel.app.
#
# Next у монорепо Vercel збирає лише з кореня репо з rootDirectory=apps/web. Кореневий .vercel належить проєкту
# awake (web), тому на час збірки його link відкладається, а link macontrol живе в apps/web/.vercel; trap повертає все.
set -euo pipefail
cd "$(dirname "$0")/.."

stage=${1:-dev}
case "$stage" in
  dev | preview) ;;
  *) echo "stage — dev або preview (не $stage)" >&2; exit 1 ;;
esac

branch=$(git rev-parse --abbrev-ref HEAD)
if [ "$branch" != dev ]; then
  echo "deploy:web тільки з гілки dev (зараз $branch)" >&2
  exit 1
fi

vercel() { npx -y vercel@66 "$@"; }
saved=.vercel.awake-saved
[ -e "$saved" ] && { echo "Знайдено $saved від перерваного деплою: поверни його в .vercel вручну" >&2; exit 1; }

restore() {
  [ -d .vercel ] && { mkdir -p apps/web/.vercel; cp .vercel/project.json apps/web/.vercel/project.json; rm -rf .vercel; }
  if [ -d "$saved" ]; then mv "$saved" .vercel; fi
}
[ -d .vercel ] && mv .vercel "$saved"
trap restore EXIT

mkdir -p .vercel
if [ -f apps/web/.vercel/project.json ]; then cp apps/web/.vercel/project.json .vercel/project.json
else vercel link --yes --project macontrol; fi

vercel pull --yes --environment=preview --git-branch=dev
# Налаштування збірки для монорепо (локально, у pulled project.json): Next з теки apps/web.
node -e '
const f=".vercel/project.json", p=require("fs"), j=JSON.parse(p.readFileSync(f));
Object.assign(j.settings, { rootDirectory: "apps/web", framework: "nextjs", nodeVersion: "26.x" });
p.writeFileSync(f, JSON.stringify(j, null, 2));'
# STAGE і на час збірки: від нього залежить, чи є прев'ю (NEXT_PUBLIC_STAGE), закрите для невідомого stage.
STAGE="$stage" vercel build
url=$(vercel deploy --prebuilt --target=preview --env STAGE="$stage" | grep -oE 'https://macontrol-[a-z0-9]+-[a-z0-9-]+\.vercel\.app' | head -1)
echo "$url"
# Стабільна адреса збірки свого stage.
vercel alias set "$url" "macontrol-$stage.vercel.app"

