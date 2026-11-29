import onnx, os
from onnxruntime.quantization import quantize_dynamic, QuantType
m = onnx.load('models/fp32.onnx')
del m.graph.value_info[:]
onnx.save(m, 'models/fp32_clean.onnx')
quantize_dynamic('models/fp32_clean.onnx', 'models/int8.onnx', weight_type=QuantType.QInt8, op_types_to_quantize=['MatMul','Gemm'])
print(os.path.getsize('models/int8.onnx')/1e6)
