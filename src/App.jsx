import { useState, useRef } from "react";

export default function App() {
  const [image, setImage] = useState(null);
  const [message, setMessage] = useState("");
  const [decodedMessage, setDecodedMessage] = useState("");
  const canvasRef = useRef(null);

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
  const encodeMessage = () => {
    if (!image || !message) {
      alert("Please upload an image and enter a message.");
      return;
    }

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

      // Convert message to binary
      const binaryMessage =
        message
          .split("")
          .map((char) => char.charCodeAt(0).toString(2).padStart(8, "0"))
          .join("") + "00000000"; // Null terminator

      if (binaryMessage.length > data.length) {
        alert("Message is too long for this image!");
        return;
      }

      // Encode into LSB of each pixel's R channel
      for (let i = 0; i < binaryMessage.length; i++) {
        data[i * 4] = (data[i * 4] & 0xfe) | parseInt(binaryMessage[i], 2);
      }

      ctx.putImageData(imgData, 0, 0);
      alert("Message encoded! Download the image to save it.");
    };
  };

  // Decode message from image
  const decodeMessage = () => {
    if (!image) {
      alert("Please upload an image to decode.");
      return;
    }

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
        const byte = binaryMessage.substr(i, 8);
        if (byte === "00000000") break;
        chars.push(String.fromCharCode(parseInt(byte, 2)));
      }

      setDecodedMessage(chars.join(""));
    };
  };

  // Download encoded image
  const downloadImage = () => {
    const canvas = canvasRef.current;
    const link = document.createElement("a");
    link.download = "encoded_image.png";
    link.href = canvas.toDataURL();
    link.click();
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white flex flex-col items-center p-6">
      <h1 className="text-3xl font-bold mb-6">🖼 Steganography Web Tool</h1>

      <input
        type="file"
        accept="image/*"
        onChange={handleImageUpload}
        className="mb-4"
      />

      {image && (
        <img
          src={image}
          alt="Uploaded"
          className="max-w-md max-h-64 mb-4 rounded shadow-lg"
        />
      )}

      <textarea
        placeholder="Enter your secret message..."
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        className="w-full max-w-md p-2 rounded text-black mb-4"
      />

      <div className="flex gap-4 mb-4">
        <button
          onClick={encodeMessage}
          className="bg-blue-500 px-4 py-2 rounded hover:bg-blue-600"
        >
          Encode
        </button>
        <button
          onClick={decodeMessage}
          className="bg-green-500 px-4 py-2 rounded hover:bg-green-600"
        >
          Decode
        </button>
        <button
          onClick={downloadImage}
          className="bg-purple-500 px-4 py-2 rounded hover:bg-purple-600"
        >
          Download
        </button>
      </div>

      {decodedMessage && (
        <div className="bg-gray-800 p-4 rounded max-w-md">
          <h2 className="text-lg font-semibold mb-2">Decoded Message:</h2>
          <p>{decodedMessage}</p>
        </div>
      )}

      <canvas ref={canvasRef} className="hidden"></canvas>
    </div>
  );
}
