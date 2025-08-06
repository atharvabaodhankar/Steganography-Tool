import { useState, useRef } from "react";
import "./App.css";

export default function App() {
  const [image, setImage] = useState(null);
  const [message, setMessage] = useState("");
  const [password, setPassword] = useState("");
  const [decodePassword, setDecodePassword] = useState("");
  const [decodedMessage, setDecodedMessage] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [notification, setNotification] = useState("");
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);

  // Show notification
  const showNotification = (msg, type = "info") => {
    setNotification({ message: msg, type });
    setTimeout(() => setNotification(""), 3000);
  };

  // Simple encryption/decryption using XOR cipher
  const encryptMessage = (text, key) => {
    if (!key) return text;
    let encrypted = "";
    for (let i = 0; i < text.length; i++) {
      const textChar = text.charCodeAt(i);
      const keyChar = key.charCodeAt(i % key.length);
      encrypted += String.fromCharCode(textChar ^ keyChar);
    }
    return encrypted;
  };

  const decryptMessage = (encryptedText, key) => {
    // XOR decryption is the same as encryption
    return encryptMessage(encryptedText, key);
  };

  // Handle image upload
  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => setImage(ev.target.result);
      reader.readAsDataURL(file);
    }
  };

  // Encode message into image
  const encodeMessage = async () => {
    if (!image || !message) {
      showNotification("Please upload an image and enter a message.", "error");
      return;
    }

    if (!password) {
      showNotification(
        "Please enter a password to secure your message.",
        "error"
      );
      return;
    }

    setIsProcessing(true);

    // Add small delay for smooth UX
    await new Promise((resolve) => setTimeout(resolve, 500));

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");

    const img = new Image();
    img.src = image;
    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      ctx.drawImage(img, 0, 0);

      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;

      // Encrypt the message with the password
      const encryptedMessage = encryptMessage(message, password);

      // Convert encrypted message to binary
      const binaryMessage =
        encryptedMessage
          .split("")
          .map((char) => char.charCodeAt(0).toString(2).padStart(8, "0"))
          .join("") + "00000000"; // Null terminator

      if (binaryMessage.length > data.length) {
        showNotification("Message is too long for this image!", "error");
        setIsProcessing(false);
        return;
      }

      // Encode into LSB of each pixel's R channel
      for (let i = 0; i < binaryMessage.length; i++) {
        data[i * 4] = (data[i * 4] & 0xfe) | parseInt(binaryMessage[i], 2);
      }

      ctx.putImageData(imgData, 0, 0);
      showNotification(
        "Message encoded and encrypted successfully! 🎉",
        "success"
      );
      setIsProcessing(false);
    };
  };

  // Decode message from image
  const decodeMessage = async () => {
    if (!image) {
      showNotification("Please upload an image to decode.", "error");
      return;
    }

    if (!decodePassword) {
      showNotification(
        "Please enter the password to decrypt the message.",
        "error"
      );
      return;
    }

    setIsProcessing(true);

    // Add small delay for smooth UX
    await new Promise((resolve) => setTimeout(resolve, 500));

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");

    const img = new Image();
    img.src = image;
    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      ctx.drawImage(img, 0, 0);

      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;

      let binaryMessage = "";
      for (let i = 0; i < data.length / 4; i++) {
        binaryMessage += (data[i * 4] & 1).toString();
      }

      // Convert binary to text until null terminator
      let chars = [];
      for (let i = 0; i < binaryMessage.length; i += 8) {
        const byte = binaryMessage.substring(i, i + 8);
        if (byte === "00000000") break;
        chars.push(String.fromCharCode(parseInt(byte, 2)));
      }

      const encryptedMessage = chars.join("");

      if (!encryptedMessage) {
        showNotification("No hidden message found in this image.", "warning");
        setIsProcessing(false);
        return;
      }

      // Decrypt the message with the provided password
      try {
        const decryptedMessage = decryptMessage(
          encryptedMessage,
          decodePassword
        );

        // Check if decryption was successful by looking for readable text
        const isReadable = /^[\x20-\x7E\s]*$/.test(decryptedMessage);

        if (isReadable && decryptedMessage.trim()) {
          setDecodedMessage(decryptedMessage);
          showNotification("Message decrypted successfully! 🔓", "success");
        } else {
          setDecodedMessage("");
          showNotification("Incorrect password or corrupted message.", "error");
        }
      } catch (error) {
        setDecodedMessage("");
        showNotification(
          "Failed to decrypt message. Check your password.",
          "error"
        );
      }

      setIsProcessing(false);
    };
  };

  // Download encoded image
  const downloadImage = () => {
    const canvas = canvasRef.current;
    const link = document.createElement("a");
    link.download = "encoded_image.png";
    link.href = canvas.toDataURL();
    link.click();
    showNotification("Image downloaded! 📥", "success");
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 text-white relative overflow-hidden">
      {/* Animated background elements */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-purple-500 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-pulse"></div>
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-blue-500 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-pulse animation-delay-2000"></div>
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-pink-500 rounded-full mix-blend-multiply filter blur-xl opacity-10 animate-pulse animation-delay-4000"></div>
      </div>

      {/* Notification */}
      {notification && (
        <div
          className={`fixed top-6 right-6 z-50 px-6 py-3 rounded-xl backdrop-blur-md border transition-all duration-300 transform ${
            notification.type === "success"
              ? "bg-green-500/20 border-green-400/30 text-green-100"
              : notification.type === "error"
              ? "bg-red-500/20 border-red-400/30 text-red-100"
              : notification.type === "warning"
              ? "bg-yellow-500/20 border-yellow-400/30 text-yellow-100"
              : "bg-blue-500/20 border-blue-400/30 text-blue-100"
          }`}
        >
          {notification.message}
        </div>
      )}

      <div className="relative z-10 flex flex-col items-center p-6 max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12 mt-8">
          <h1 className="text-5xl font-bold mb-4 bg-gradient-to-r from-purple-400 via-pink-400 to-blue-400 bg-clip-text text-transparent">
            🔐 Steganography Studio
          </h1>
          <p className="text-slate-300 text-lg max-w-2xl">
            Hide secret messages within images using advanced steganographic
            techniques. Your secrets, invisible to the naked eye.
          </p>
        </div>

        {/* Main content area */}
        <div className="w-full max-w-4xl grid lg:grid-cols-2 gap-8">
          {/* Left panel - Upload & Controls */}
          <div className="space-y-6">
            {/* Image upload area */}
            <div className="bg-white/5 backdrop-blur-md rounded-2xl border border-white/10 p-6 hover:bg-white/10 transition-all duration-300">
              <h3 className="text-xl font-semibold mb-4 flex items-center gap-2">
                📸 Image Upload
              </h3>

              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-purple-400/50 rounded-xl p-8 text-center cursor-pointer hover:border-purple-400 hover:bg-purple-500/5 transition-all duration-300"
              >
                {image ? (
                  <div className="space-y-4">
                    <img
                      src={image}
                      alt="Uploaded"
                      className="max-w-full max-h-48 mx-auto rounded-lg shadow-2xl"
                    />
                    <p className="text-sm text-slate-300">
                      Click to change image
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="text-4xl">📁</div>
                    <div>
                      <p className="text-lg font-medium">
                        Drop your image here
                      </p>
                      <p className="text-sm text-slate-400">
                        or click to browse
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
            </div>

            {/* Message input */}
            <div className="bg-white/5 backdrop-blur-md rounded-2xl border border-white/10 p-6">
              <h3 className="text-xl font-semibold mb-4 flex items-center gap-2">
                ✍️ Secret Message
              </h3>
              <textarea
                placeholder="Enter your secret message here..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full h-32 p-4 bg-white/10 backdrop-blur-sm rounded-xl border border-white/20 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-400 focus:border-transparent resize-none transition-all duration-300"
              />
              <div className="mt-2 text-sm text-slate-400">
                {message.length} characters
              </div>
            </div>

            {/* Password input for encoding */}
            <div className="bg-white/5 backdrop-blur-md rounded-2xl border border-white/10 p-6">
              <h3 className="text-xl font-semibold mb-4 flex items-center gap-2">
                🔑 Encryption Password
              </h3>
              <input
                type="password"
                placeholder="Enter password to encrypt your message..."
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full p-4 bg-white/10 backdrop-blur-sm rounded-xl border border-white/20 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-400 focus:border-transparent transition-all duration-300"
              />
              <div className="mt-2 text-sm text-slate-400">
                This password will be required to decrypt the message
              </div>
            </div>
          </div>

          {/* Right panel - Actions & Results */}
          <div className="space-y-6">
            {/* Decode password input */}
            <div className="bg-white/5 backdrop-blur-md rounded-2xl border border-white/10 p-6">
              <h3 className="text-xl font-semibold mb-4 flex items-center gap-2">
                🔓 Decryption Password
              </h3>
              <input
                type="password"
                placeholder="Enter password to decrypt hidden message..."
                value={decodePassword}
                onChange={(e) => setDecodePassword(e.target.value)}
                className="w-full p-4 bg-white/10 backdrop-blur-sm rounded-xl border border-white/20 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent transition-all duration-300"
              />
              <div className="mt-2 text-sm text-slate-400">
                Required to reveal hidden messages
              </div>
            </div>

            {/* Action buttons */}
            <div className="bg-white/5 backdrop-blur-md rounded-2xl border border-white/10 p-6">
              <h3 className="text-xl font-semibold mb-4 flex items-center gap-2">
                ⚡ Actions
              </h3>
              <div className="grid grid-cols-1 gap-4">
                <button
                  onClick={encodeMessage}
                  disabled={isProcessing}
                  className="group relative px-6 py-4 bg-gradient-to-r from-purple-500 to-pink-500 rounded-xl font-semibold text-white shadow-lg hover:shadow-purple-500/25 hover:scale-105 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                >
                  <span className="flex items-center justify-center gap-2">
                    {isProcessing ? (
                      <>
                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                        Processing...
                      </>
                    ) : (
                      <>🔒 Encode Message</>
                    )}
                  </span>
                </button>

                <button
                  onClick={decodeMessage}
                  disabled={isProcessing}
                  className="group relative px-6 py-4 bg-gradient-to-r from-blue-500 to-cyan-500 rounded-xl font-semibold text-white shadow-lg hover:shadow-blue-500/25 hover:scale-105 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                >
                  <span className="flex items-center justify-center gap-2">
                    {isProcessing ? (
                      <>
                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                        Processing...
                      </>
                    ) : (
                      <>🔓 Decode Message</>
                    )}
                  </span>
                </button>

                <button
                  onClick={downloadImage}
                  disabled={!image}
                  className="group relative px-6 py-4 bg-gradient-to-r from-green-500 to-emerald-500 rounded-xl font-semibold text-white shadow-lg hover:shadow-green-500/25 hover:scale-105 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                >
                  <span className="flex items-center justify-center gap-2">
                    📥 Download Image
                  </span>
                </button>
              </div>
            </div>

            {/* Decoded message display */}
            {decodedMessage && (
              <div className="bg-white/5 backdrop-blur-md rounded-2xl border border-white/10 p-6 animate-in slide-in-from-bottom-4 duration-500">
                <h3 className="text-xl font-semibold mb-4 flex items-center gap-2">
                  🔍 Decoded Message
                </h3>
                <div className="bg-gradient-to-r from-green-500/10 to-emerald-500/10 border border-green-400/20 rounded-xl p-4">
                  <p className="text-green-100 font-mono break-words">
                    {decodedMessage}
                  </p>
                </div>
              </div>
            )}

            {/* Info panel */}
            <div className="bg-white/5 backdrop-blur-md rounded-2xl border border-white/10 p-6">
              <h3 className="text-xl font-semibold mb-4 flex items-center gap-2">
                💡 How it works
              </h3>
              <div className="space-y-3 text-sm text-slate-300">
                <p>• Upload an image and enter your secret message</p>
                <p>• Set a strong password to encrypt your message</p>
                <p>
                  • Click "Encode" to hide the encrypted message in the image
                </p>
                <p>• Download the encoded image - it looks identical!</p>
                <p>• To decode: upload the image, enter the correct password</p>
                <p>• Without the password, the message remains secure! 🔒</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <canvas ref={canvasRef} className="hidden"></canvas>
    </div>
  );
}
