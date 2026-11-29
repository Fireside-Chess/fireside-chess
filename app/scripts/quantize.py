# Shrink Maia3-5M to 8-bit weights (7.8 MB), as in docs/maia3-test-findings.md.
# Needs: pip install onnx onnxruntime. Run from app/: npm run model
import os, onnx
from onnxruntime.quantization import quantize_dynamic, QuantType
src, tmp, out = 'node_modules/maia3-js/models/maia3_5m.onnx', 'public/models/fp32_clean.onnx', 'public/models/maia3_5m_int8.onnx'
os.makedirs('public/models', exist_ok=True)
m = onnx.load(src)
del m.graph.value_info[:]
onnx.save(m, tmp)
quantize_dynamic(tmp, out, weight_type=QuantType.QInt8, op_types_to_quantize=['MatMul', 'Gemm'])
os.remove(tmp)
print(out, round(os.path.getsize(out) / 1e6, 1), 'MB')
