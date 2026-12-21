#define COBJMACROS
#include <windows.h>
#include <mmdeviceapi.h>
#include <audioclient.h>
#include <mmreg.h>
#include <ks.h>
#include <ksmedia.h>
#include <cstdio>
#include <vector>
#include <cstdint>
#include <io.h>
#include <fcntl.h>

// WASAPI delivers the default output mix; stdout carries mono float32 PCM.
int main() {
  _setmode(_fileno(stdout), _O_BINARY);
  if (FAILED(CoInitializeEx(nullptr, COINIT_MULTITHREADED))) return 1;
  IMMDeviceEnumerator* enumerator = nullptr;
  IMMDevice* device = nullptr;
  IAudioClient* client = nullptr;
  IAudioCaptureClient* capture = nullptr;
  WAVEFORMATEX* format = nullptr;
  HRESULT hr = CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, __uuidof(IMMDeviceEnumerator), reinterpret_cast<void**>(&enumerator));
  if (SUCCEEDED(hr)) hr = enumerator->GetDefaultAudioEndpoint(eRender, eConsole, &device);
  if (SUCCEEDED(hr)) hr = device->Activate(__uuidof(IAudioClient), CLSCTX_ALL, nullptr, reinterpret_cast<void**>(&client));
  if (SUCCEEDED(hr)) hr = client->GetMixFormat(&format);
  bool isFloat = false, isPcm = false;
  if (SUCCEEDED(hr)) {
    isFloat = format->wFormatTag == WAVE_FORMAT_IEEE_FLOAT;
    isPcm = format->wFormatTag == WAVE_FORMAT_PCM;
    if (format->wFormatTag == WAVE_FORMAT_EXTENSIBLE && format->cbSize >= 22) {
      auto* ext = reinterpret_cast<WAVEFORMATEXTENSIBLE*>(format);
      isFloat = IsEqualGUID(ext->SubFormat, KSDATAFORMAT_SUBTYPE_IEEE_FLOAT);
      isPcm = IsEqualGUID(ext->SubFormat, KSDATAFORMAT_SUBTYPE_PCM);
    }
    if (!format->nChannels || !((isFloat && format->wBitsPerSample == 32) || (isPcm && format->wBitsPerSample == 16))) hr = E_FAIL;
  }
  if (SUCCEEDED(hr)) hr = client->Initialize(AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_LOOPBACK, 1000000, 0, format, nullptr);
  if (SUCCEEDED(hr)) hr = client->GetService(__uuidof(IAudioCaptureClient), reinterpret_cast<void**>(&capture));
  if (SUCCEEDED(hr)) hr = client->Start();
  if (SUCCEEDED(hr)) {
    fprintf(stderr, "{\"message_type\":\"stream_start\",\"sample_rate\":%lu}\n", static_cast<unsigned long>(format->nSamplesPerSec));
    fflush(stderr);
    while (true) {
      DWORD available = 0;
      HANDLE input = GetStdHandle(STD_INPUT_HANDLE);
      if (!PeekNamedPipe(input, nullptr, 0, nullptr, &available, nullptr) || available > 0) break;
      UINT32 packet = 0;
      hr = capture->GetNextPacketSize(&packet);
      if (FAILED(hr)) break;
      while (packet) {
        BYTE* data = nullptr; UINT32 frames = 0; DWORD flags = 0;
        hr = capture->GetBuffer(&data, &frames, &flags, nullptr, nullptr);
        if (FAILED(hr)) break;
        std::vector<float> mono(frames, 0.0f);
        if (!(flags & AUDCLNT_BUFFERFLAGS_SILENT)) {
          for (UINT32 i = 0; i < frames; ++i) {
            for (unsigned c = 0; c < format->nChannels; ++c) {
              const size_t index = static_cast<size_t>(i) * format->nChannels + c;
              mono[i] += isFloat ? reinterpret_cast<const float*>(data)[index] : reinterpret_cast<const int16_t*>(data)[index] / 32768.0f;
            }
            mono[i] /= format->nChannels;
          }
        }
        if (fwrite(mono.data(), sizeof(float), frames, stdout) != frames || fflush(stdout) != 0) hr = E_FAIL;
        capture->ReleaseBuffer(frames);
        if (FAILED(hr)) break;
        hr = capture->GetNextPacketSize(&packet);
        if (FAILED(hr)) break;
      }
      if (FAILED(hr)) break;
      Sleep(10);
    }
    client->Stop();
  }
  if (format) CoTaskMemFree(format);
  if (capture) capture->Release();
  if (client) client->Release();
  if (device) device->Release();
  if (enumerator) enumerator->Release();
  CoUninitialize();
  return FAILED(hr) ? 1 : 0;
}
