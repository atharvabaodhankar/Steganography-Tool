import { useState, useRef } from "react";
import "./App.css";

export default function App() {
  const [activeTab, setActiveTab] = useState("encode");
  const [encodeImage, setEncodeImage] = useState(null);
  const [decodeImage, setDecodeImage] = useState(null);
  const [message, setMessage] = useState("");
  const [password, setPassword] = useState("");
  const [decodePassword, setDecodePassword] = useState("");
  const [decodedMessage, setDecodedMessage] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [notification, setNotification] = useState("");
  const canvasRef = useRef(null);
  const encodeFileInputRef = useRef(null);
  const decodeFileInputRef = useRef(null);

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

  // Handle image upload for encoding
  const handleEncodeImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => setEncodeImage(ev.target.result);
      reader.readAsDataURL(file);
    }
  };

  // Handle image upload for decoding
  const handleDecodeImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => setDecodeImage(ev.target.result);
      reader.readAsDataURL(file);
    }
  };

  // Encode message into image
  const encodeMessage = async () => {
    if (!encodeImage || !message) {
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
    img.src = encodeImage;
    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      ctx.drawImage(img, 0, 0);

      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;

      // Encrypt the message with the password
      const encryptedMessage = encryptMessage(message, password);

      // Store message length as first 32 bits (4 bytes) for better decoding
      const messageLength = encryptedMessage.length;
      const lengthBinary = messageLength.toString(2).padStart(32, "0");

      // Convert encrypted message to binary
      const messageBinary = encryptedMessage
        .split("")
        .map((char) => char.charCodeAt(0).toString(2).padStart(8, "0"))
        .join("");

      // Combine length + message + null terminator for extra safety
      const binaryMessage = lengthBinary + messageBinary + "00000000";

      // Check if image has enough capacity (each pixel can store 1 bit in R channel)
      const maxCapacity = Math.floor(data.length / 4); // Total pixels
      if (binaryMessage.length > maxCapacity) {
        showNotification(
          `Message too long! Image can store ${Math.floor(maxCapacity / 8)} characters, but message is ${encryptedMessage.length} characters.`,
          "error"
        );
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
    if (!decodeImage) {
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
    img.src = decodeImage;
    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      ctx.drawImage(img, 0, 0);

      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;

      // Extract binary data from LSB of R channel
      let binaryMessage = "";
      const totalPixels = Math.floor(data.length / 4);
      
      // First, extract enough bits to read the message length (32 bits)
      for (let i = 0; i < Math.min(32, totalPixels); i++) {
        binaryMessage += (data[i * 4] & 1).toString();
      }

      // Get message length from first 32 bits
      const messageLength = parseInt(binaryMessage.substring(0, 32), 2);
      
      // Validate message length
      if (messageLength <= 0 || messageLength > 10000) {
        showNotification("No valid hidden message found in this image.", "warning");
        setIsProcessing(false);
        return;
      }

      // Calculate total bits needed: 32 (length) + messageLength*8 (message) + 8 (null terminator)
      const totalBitsNeeded = 32 + (messageLength * 8) + 8;
      
      if (totalBitsNeeded > totalPixels) {
        showNotification("Image data appears corrupted or incomplete.", "error");
        setIsProcessing(false);
        return;
      }

      // Extract the complete binary message
      binaryMessage = "";
      for (let i = 0; i < totalBitsNeeded; i++) {
        binaryMessage += (data[i * 4] & 1).toString();
      }

      // Skip the length header (first 32 bits) and extract message
      const messageBinary = binaryMessage.substring(32, 32 + (messageLength * 8));
      
      // Convert binary to characters
      let chars = [];
      for (let i = 0; i < messageBinary.length; i += 8) {
        const byte = messageBinary.substring(i, i + 8);
        if (byte.length === 8) {
          chars.push(String.fromCharCode(parseInt(byte, 2)));
        }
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

        {/* Tab Navigation */}
        <div className="w-full max-w-2xl mb-8">
          <div className="bg-white/5 backdrop-blur-md rounded-2xl border border-white/10 p-2">
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setActiveTab("encode")}
                className={`px-6 py-3 rounded-xl font-semibold transition-all duration-300 ${
                  activeTab === "encode"
                    ? "bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-lg"
                    : "text-slate-300 hover:text-white hover:bg-white/10"
                }`}
              >
                🔒 Hide Message
              </button>
              <button
                onClick={() => setActiveTab("decode")}
                className={`px-6 py-3 rounded-xl font-semibold transition-all duration-300 ${
                  activeTab === "decode"
                    ? "bg-gradient-to-r from-blue-500 to-cyan-500 text-white shadow-lg"
                    : "text-slate-300 hover:text-white hover:bg-white/10"
                }`}
              >
                🔓 Reveal Message
              </button>
            </div>
          </div>
        </div>

        {/* Tab Content */}
        <div className="w-full max-w-2xl">
          {activeTab === "encode" ? (
            /* ENCODE SECTION */
            <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">
              {/* Image upload for encoding */}
              <div className="bg-white/5 backdrop-blur-md rounded-2xl border border-white/10 p-6">
                <h3 className="text-xl font-semibold mb-4 flex items-center gap-2">
                  📸 Select Image
                </h3>
                <div
                  onClick={() => encodeFileInputRef.current?.click()}
                  className="border-2 border-dashed border-purple-400/50 rounded-xl p-8 text-center cursor-pointer hover:border-purple-400 hover:bg-purple-500/5 transition-all duration-300"
                >
                  {encodeImage ? (
                    <div className="space-y-4">
                      <img
                        src={encodeImage}
                        alt="Image to encode"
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
                          Choose image to hide message in
                        </p>
                        <p className="text-sm text-slate-400">
                          Click to browse files
                        </p>
                      </div>
                    </div>
                  )}
                </div>
                <input
                  ref={encodeFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleEncodeImageUpload}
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
                  🔑 Set Password
                </h3>
                <input
                  type="password"
                  placeholder="Create a strong password..."
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full p-4 bg-white/10 backdrop-blur-sm rounded-xl border border-white/20 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-400 focus:border-transparent transition-all duration-300"
                />
                <div className="mt-2 text-sm text-slate-400">
                  Remember this password - you'll need it to reveal the message
                </div>
              </div>

              {/* Encode button */}
              <div className="flex gap-4">
                <button
                  onClick={encodeMessage}
                  disabled={isProcessing}
                  className="flex-1 px-6 py-4 bg-gradient-to-r from-purple-500 to-pink-500 rounded-xl font-semibold text-white shadow-lg hover:shadow-purple-500/25 hover:scale-105 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                >
                  <span className="flex items-center justify-center gap-2">
                    {isProcessing ? (
                      <>
                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                        Hiding Message...
                      </>
                    ) : (
                      <>🔒 Hide Message in Image</>
                    )}
                  </span>
                </button>

                <button
                  onClick={downloadImage}
                  disabled={!encodeImage}
                  className="px-6 py-4 bg-gradient-to-r from-green-500 to-emerald-500 rounded-xl font-semibold text-white shadow-lg hover:shadow-green-500/25 hover:scale-105 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                >
                  📥 Download
                </button>
              </div>

              {/* Encode instructions */}
              <div className="bg-gradient-to-r from-purple-500/10 to-pink-500/10 border border-purple-400/20 rounded-xl p-4">
                <h4 className="font-semibold mb-2 text-purple-200">
                  How to hide a message:
                </h4>
                <div className="space-y-1 text-sm text-purple-100">
                  <p>1. Upload an image (PNG, JPG, etc.)</p>
                  <p>2. Type your secret message</p>
                  <p>3. Set a strong password</p>
                  <p>4. Click "Hide Message" and download the result</p>
                </div>
              </div>
            </div>
          ) : (
            /* DECODE SECTION */
            <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">
              {/* Image upload for decoding */}
              <div className="bg-white/5 backdrop-blur-md rounded-2xl border border-white/10 p-6">
                <h3 className="text-xl font-semibold mb-4 flex items-center gap-2">
                  � SeDlect Encoded Image
                </h3>
                <div
                  onClick={() => decodeFileInputRef.current?.click()}
                  className="border-2 border-dashed border-blue-400/50 rounded-xl p-8 text-center cursor-pointer hover:border-blue-400 hover:bg-blue-500/5 transition-all duration-300"
                >
                  {decodeImage ? (
                    <div className="space-y-4">
                      <img
                        src={decodeImage}
                        alt="Image to decode"
                        className="max-w-full max-h-48 mx-auto rounded-lg shadow-2xl"
                      />
                      <p className="text-sm text-slate-300">
                        Click to change image
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="text-4xl">🔍</div>
                      <div>
                        <p className="text-lg font-medium">
                          Choose image with hidden message
                        </p>
                        <p className="text-sm text-slate-400">
                          Click to browse files
                        </p>
                      </div>
                    </div>
                  )}
                </div>
                <input
                  ref={decodeFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleDecodeImageUpload}
                  className="hidden"
                />
              </div>

              {/* Password input for decoding */}
              <div className="bg-white/5 backdrop-blur-md rounded-2xl border border-white/10 p-6">
                <h3 className="text-xl font-semibold mb-4 flex items-center gap-2">
                  🔑 Enter Password
                </h3>
                <input
                  type="password"
                  placeholder="Enter the password used to hide the message..."
                  value={decodePassword}
                  onChange={(e) => setDecodePassword(e.target.value)}
                  className="w-full p-4 bg-white/10 backdrop-blur-sm rounded-xl border border-white/20 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent transition-all duration-300"
                />
                <div className="mt-2 text-sm text-slate-400">
                  This must match the password used when hiding the message
                </div>
              </div>

              {/* Decode button */}
              <button
                onClick={decodeMessage}
                disabled={isProcessing}
                className="w-full px-6 py-4 bg-gradient-to-r from-blue-500 to-cyan-500 rounded-xl font-semibold text-white shadow-lg hover:shadow-blue-500/25 hover:scale-105 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
              >
                <span className="flex items-center justify-center gap-2">
                  {isProcessing ? (
                    <>
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      Revealing Message...
                    </>
                  ) : (
                    <>🔓 Reveal Hidden Message</>
                  )}
                </span>
              </button>

              {/* Decoded message display */}
              {decodedMessage && (
                <div className="bg-white/5 backdrop-blur-md rounded-2xl border border-white/10 p-6 animate-in slide-in-from-bottom-4 duration-500">
                  <h3 className="text-xl font-semibold mb-4 flex items-center gap-2">
                    🎉 Hidden Message Revealed
                  </h3>
                  <div className="bg-gradient-to-r from-green-500/10 to-emerald-500/10 border border-green-400/20 rounded-xl p-4">
                    <p className="text-green-100 font-mono break-words text-lg">
                      {decodedMessage}
                    </p>
                  </div>
                </div>
              )}

              {/* Decode instructions */}
              <div className="bg-gradient-to-r from-blue-500/10 to-cyan-500/10 border border-blue-400/20 rounded-xl p-4">
                <h4 className="font-semibold mb-2 text-blue-200">
                  How to reveal a message:
                </h4>
                <div className="space-y-1 text-sm text-blue-100">
                  <p>1. Upload an image that contains a hidden message</p>
                  <p>2. Enter the correct password</p>
                  <p>3. Click "Reveal Hidden Message"</p>
                  <p>4. The secret message will appear below</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <canvas ref={canvasRef} className="hidden"></canvas>
    </div>
  );
}
