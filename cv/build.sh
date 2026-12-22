#!/bin/sh
# Compila cv.tex e aggiorna il PDF che il sito fa scaricare.
set -e
cd "$(dirname "$0")"
out=$(mktemp -d)
pdflatex -interaction=nonstopmode -halt-on-error -output-directory "$out" cv.tex > "$out/build.txt" || { tail -20 "$out/build.txt"; exit 1; }
cp "$out/cv.pdf" ../public/cv-antonio-fiume.pdf
