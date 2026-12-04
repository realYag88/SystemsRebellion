# src/template.html に src/engine.js を埋め込み、公開用の index.html(1枚)を作る
import pathlib
d = pathlib.Path(__file__).parent
t = (d / 'src' / 'template.html').read_text(encoding='utf-8')
e = (d / 'src' / 'engine.js').read_text(encoding='utf-8')
(d / 'index.html').write_text(t.replace('/*ENGINE*/', e), encoding='utf-8')
print('built', (d / 'index.html').stat().st_size, 'bytes')
