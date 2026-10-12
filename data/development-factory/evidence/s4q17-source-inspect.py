from pathlib import Path
from docx import Document
from docx.oxml.ns import qn

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / 'data/development-factory/evidence/s4q17-source-images'
OUT.mkdir(parents=True, exist_ok=True)

for label, filename, start, end in [
    ('booklet', 'Documentation/Secondary4/Sec 4 Math SO.docx', 449, 455),
    ('solution', 'Documentation/Secondary4/Sec 4 Math SO Solutions.docx', 222, 245),
]:
    doc = Document(ROOT / filename)
    print(label, filename)
    for index in range(start, end + 1):
        paragraph = doc.paragraphs[index]
        images = []
        for node in paragraph._p.iter():
            rel = node.get(qn('r:embed')) or node.get(qn('r:id'))
            if rel and rel in doc.part.related_parts:
                part = doc.part.related_parts[rel]
                if part.content_type.startswith('image/'):
                    suffix = Path(part.partname).suffix or '.bin'
                    path = OUT / f'{label}-p{index}-{len(images)}{suffix}'
                    path.write_bytes(part.blob)
                    images.append(path.name)
        math_count = len(paragraph._p.xpath('.//m:oMath')) + len(paragraph._p.xpath('.//m:oMathPara'))
        print(index, repr(paragraph.text), 'images=', images, 'math_nodes=', math_count)
