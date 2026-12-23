# Bella's voice for the app's narrator (worker/voice/service.ts), as a Cloudflare Container.
# The model is baked in, so a container that wakes up needs no internet.
FROM python:3.12-slim

WORKDIR /voice

# Kokoro 82M (Apache 2.0, https://huggingface.co/hexgrad/Kokoro-82M) in ONNX form, checked
# against the files Trevor heard on the samples page. Before the code, so a change to the
# server never uploads the model again.
ADD --checksum=sha256:7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5 \
	https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx \
	/voice/
ADD --checksum=sha256:bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d \
	https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin \
	/voice/

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY server.py .
EXPOSE 8080
CMD ["python", "-u", "server.py"]
