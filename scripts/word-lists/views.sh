#!/bin/sh
# English Wikipedia page views for one month (default: last month), from Wikimedia's public
# pageview_complete dump, user agents only. Prints "title<TAB>views" for each article with at
# least MIN views (default 300), summed over desktop and mobile. The dump is sorted by wiki, so
# reading stops once English Wikipedia ends. Uses lbzip2 when installed, as it is much faster.
#
# Usage: scripts/word-lists/views.sh [YYYY-MM] [MIN] > views.tsv
set -e
MONTH=${1:-$(date -u -d "$(date -u +%Y-%m-01) -1 month" +%Y-%m)}
MIN=${2:-300}
Y=${MONTH%-*}; M=${MONTH#*-}
UNZIP=bzip2; command -v lbzip2 >/dev/null && UNZIP=lbzip2
curl -sfL -A "GrimbinderWordLists/1.0 (https://github.com/Phauks/the-midnight-saloon)" \
  "https://dumps.wikimedia.org/other/pageview_complete/monthly/$Y/$Y-$M/pageviews-$Y$M-user.bz2" |
  $UNZIP -dc 2>/dev/null |
  awk -v min="$MIN" '
    $1 == "en.wikipedia" { seen = 1; if ($2 != t) { if (t != "" && v >= min) print t "\t" v; t = $2; v = 0 } v += $(NF-1); next }
    seen { exit }
    END { if (t != "" && v >= min) print t "\t" v }'
