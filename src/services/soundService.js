export async function playCelebrationSound() {
  let audioContext;

  try {
    const AudioContext =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContext) return;

    audioContext = new AudioContext();

    await audioContext.resume();

    const start = audioContext.currentTime;

    const notes = [
      { frequency: 523.25, delay: 0 },
      { frequency: 659.25, delay: 0.15 },
      { frequency: 783.99, delay: 0.30 },
      { frequency: 1046.50, delay: 0.48 }
    ];

    notes.forEach(({ frequency, delay }) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();

      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;

      const time = start + delay;

      gain.gain.setValueAtTime(0.001, time);

      gain.gain.exponentialRampToValueAtTime(
        0.25,
        time + 0.025
      );

      gain.gain.exponentialRampToValueAtTime(
        0.001,
        time + 0.65
      );

      oscillator.connect(gain);
      gain.connect(audioContext.destination);

      oscillator.start(time);
      oscillator.stop(time + 0.7);
    });

    setTimeout(() => {
      audioContext.close().catch(() => {});
    }, 1600);

  } catch (error) {
    console.warn('No se pudo reproducir el sonido:', error);

    if (audioContext) {
      audioContext.close().catch(() => {});
    }
  }
}