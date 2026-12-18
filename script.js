class SoundManager {
  constructor() {
    this.audioContext = null;
  }

  play(type) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    if (!this.audioContext) {
      this.audioContext = new AudioContextClass();
    }

    if (this.audioContext.state === "suspended") {
      this.audioContext.resume();
    }

    const notes = type === "correct" ? [660, 880] : [220, 165];

    notes.forEach((frequency, index) => {
      const oscillator = this.audioContext.createOscillator();
      const gain = this.audioContext.createGain();
      const startTime = this.audioContext.currentTime + index * 0.13;

      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, startTime);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(0.18, startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.2);

      oscillator.connect(gain);
      gain.connect(this.audioContext.destination);
      oscillator.start(startTime);
      oscillator.stop(startTime + 0.22);
    });
  }
}

class QuizGame {
  constructor() {
    this.setupForm = document.getElementById("quizOptions");
    this.startButton = document.getElementById("startQuiz");
    this.questionsContainer = document.getElementById("questionsContainer");
    this.playerNameInput = document.getElementById("playerName");
    this.categoryInput = document.getElementById("categoryMenu");
    this.difficultyInput = document.getElementById("difficultyOptions");
    this.questionsNumberInput = document.getElementById("questionsNumber");
    this.soundManager = new SoundManager();

    this.questions = [];
    this.currentQuestionIndex = 0;
    this.score = 0;
    this.timeLeft = 15;
    this.timerInterval = null;
    this.answerLocked = false;
    this.playerName = "Player";
    this.categoryName = "Random Category";
    this.difficulty = "easy";
    this.totalQuestions = 10;

    this.categoryNames = {
      "": "Random Category",
      "9": "General Knowledge",
      "18": "Computers",
      "21": "Sports",
      "23": "History",
      "17": "Science"
    };

    this.bindEvents();
  }

  bindEvents() {
    this.startButton.addEventListener("click", () => this.startGame());

    document.querySelectorAll(".number-btn").forEach((button) => {
      button.addEventListener("click", () => {
        const currentValue = Number(this.questionsNumberInput.value) || 1;
        const action = button.dataset.action;
        const nextValue = action === "increment" ? currentValue + 1 : currentValue - 1;

        this.questionsNumberInput.value = Math.min(50, Math.max(1, nextValue));
      });
    });

    this.questionsNumberInput.addEventListener("change", () => {
      const value = Number(this.questionsNumberInput.value);
      this.questionsNumberInput.value = Math.min(50, Math.max(1, value || 1));
    });

    document.addEventListener("keydown", (event) => {
      if (this.questionsContainer.querySelector(".question-card") === null) return;
      if (this.answerLocked || !/^[1-4]$/.test(event.key)) return;
      if (event.target.matches("input, textarea, select")) return;

      const answerButtons = this.questionsContainer.querySelectorAll(".answer-btn");
      const selectedButton = answerButtons[Number(event.key) - 1];

      if (selectedButton) selectedButton.click();
    });
  }

  async startGame() {
    const amount = Number(this.questionsNumberInput.value);

    if (!Number.isInteger(amount) || amount < 1 || amount > 50) {
      this.showFormError("Please enter a number between 1 and 50.");
      return;
    }

    this.playerName = this.playerNameInput.value.trim() || "Player";
    this.categoryName = this.categoryNames[this.categoryInput.value] || "Random Category";
    this.difficulty = this.difficultyInput.value || "easy";
    this.totalQuestions = amount;
    this.currentQuestionIndex = 0;
    this.score = 0;
    this.questions = [];
    this.answerLocked = false;

    this.setupForm.classList.add("hidden");
    this.showLoading();

    try {
      const questions = await this.fetchQuestions();

      if (!questions.length) {
        throw new Error("No questions were found. Try another category or difficulty.");
      }

      this.questions = questions;
      this.totalQuestions = questions.length;
      this.showQuestion();

    } catch (error) {
      this.showError(error.message);
    }
  }

  async fetchQuestions() {
    const params = new URLSearchParams({
      amount: this.totalQuestions,
      difficulty: this.difficulty
    });

    if (this.categoryInput.value) {
      params.set("category", this.categoryInput.value);
    }

    const response = await fetch(`https://opentdb.com/api.php?${params.toString()}`);

    if (!response.ok) {
      throw new Error("Unable to connect to the questions server. Please try again.");
    }

    const data = await response.json();

    if (data.response_code === 1) {
      throw new Error("Not enough questions for these settings. Choose fewer questions or another category.");
    }

    if (data.response_code !== 0) {
      throw new Error("Questions could not be loaded. Please try again.");
    }

    return data.results.map((item) => {
      const answers = [...item.incorrect_answers, item.correct_answer]
        .map((answer) => this.decodeHTML(answer));

      return {
        question: this.decodeHTML(item.question),
        correctAnswer: this.decodeHTML(item.correct_answer),
        answers: this.shuffleArray(answers),
        type: item.type,
        category: this.decodeHTML(item.category)
      };
    });
  }

  decodeHTML(value) {
    const textarea = document.createElement("textarea");
    textarea.innerHTML = value;
    return textarea.value;
  }

  escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[character]);
  }

  shuffleArray(array) {
    const shuffled = [...array];

    for (let index = shuffled.length - 1; index > 0; index--) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]];
    }

    return shuffled;
  }

  showLoading() {
    this.questionsContainer.innerHTML = `
      <div class="game-card loading-overlay">
        <div class="loading-spinner"></div>
        <p class="loading-text">Loading Questions...</p>
      </div>
    `;
  }

  showQuestion() {
    this.clearTimer();
    this.answerLocked = false;
    this.timeLeft = 15;

    const question = this.questions[this.currentQuestionIndex];
    const questionNumber = this.currentQuestionIndex + 1;
    const progress = (questionNumber / this.totalQuestions) * 100;

    const difficultyIcon = {
      easy: "fa-face-smile",
      medium: "fa-face-meh",
      hard: "fa-skull"
    }[this.difficulty];

    const answersHTML = question.answers.map((answer, index) => `
      <button class="answer-btn" type="button" data-answer="${this.escapeHTML(answer)}">
        <span class="answer-key">${index + 1}</span>
        <span class="answer-text">${this.escapeHTML(answer)}</span>
      </button>
    `).join("");

    this.questionsContainer.innerHTML = `
      <section class="game-card question-card">

        <div class="xp-bar-container">
          <div class="xp-bar-header">
            <span class="xp-label">
              <i class="fa-solid fa-bolt"></i> Progress
            </span>
            <span class="xp-value">Round ${questionNumber}/${this.totalQuestions}</span>
          </div>

          <div class="xp-bar">
            <div class="xp-bar-fill" style="width: ${progress}%"></div>
          </div>
        </div>

        <div class="stats-row">
          <div class="stat-badge category">
            <i class="fa-solid fa-bookmark"></i>
            <span>${this.escapeHTML(this.categoryName)}</span>
          </div>

          <div class="stat-badge difficulty ${this.difficulty}">
            <i class="fa-solid ${difficultyIcon}"></i>
            <span>${this.difficulty}</span>
          </div>

          <div class="stat-badge timer">
            <i class="fa-solid fa-stopwatch"></i>
            <span class="timer-value">15</span>s
          </div>

          <div class="stat-badge counter">
            <i class="fa-solid fa-gamepad"></i>
            <span>${questionNumber}/${this.totalQuestions}</span>
          </div>
        </div>

        <h2 class="question-text">${this.escapeHTML(question.question)}</h2>

        <div class="answers-grid">${answersHTML}</div>

        <p class="keyboard-hint">
          <i class="fa-regular fa-keyboard"></i>
          Press 1-${question.answers.length} to select
        </p>

        <div class="score-panel">
          <div class="score-item">
            <div class="score-item-label">Score</div>
            <div class="score-item-value">${this.score}</div>
          </div>
        </div>

      </section>
    `;

    const answersGrid = this.questionsContainer.querySelector(".answers-grid");

    answersGrid.addEventListener("click", (event) => {
      const button = event.target.closest(".answer-btn");

      if (!button) return;

      this.checkAnswer(button);
    });

    this.startTimer();
  }

  startTimer() {
    this.clearTimer();

    this.timerInterval = setInterval(() => {
      this.timeLeft--;

      const timerBadge = this.questionsContainer.querySelector(".stat-badge.timer");
      const timerValue = this.questionsContainer.querySelector(".timer-value");

      if (timerValue) timerValue.textContent = this.timeLeft;

      if (timerBadge && this.timeLeft <= 5) {
        timerBadge.classList.add("warning");
      }

      if (this.timeLeft <= 0) {
        this.clearTimer();
        this.checkAnswer(null);
      }

    }, 1000);
  }

  checkAnswer(selectedButton) {
    if (this.answerLocked) return;

    this.answerLocked = true;
    this.clearTimer();

    const question = this.questions[this.currentQuestionIndex];
    const correctAnswer = question.correctAnswer;
    const answerButtons = this.questionsContainer.querySelectorAll(".answer-btn");
    const selectedAnswer = selectedButton ? selectedButton.dataset.answer : null;
    const isCorrect = selectedAnswer === correctAnswer;

    answerButtons.forEach((button) => {
      button.disabled = true;

      if (button.dataset.answer === correctAnswer) {
        button.classList.add("correct-reveal");
      }
    });

    if (selectedButton) {
      selectedButton.classList.add(isCorrect ? "correct" : "wrong");
    }

    if (isCorrect) {
      this.score++;
      this.soundManager.play("correct");
    } else if (selectedButton) {
      this.soundManager.play("wrong");
    }

    const scoreValue = this.questionsContainer.querySelector(".score-item-value");

    if (scoreValue) {
      scoreValue.textContent = this.score;
    }

    if (!selectedButton) {
      const questionCard = this.questionsContainer.querySelector(".question-card");

      questionCard.insertAdjacentHTML(
        "beforeend",
        '<div class="time-up-message"><i class="fa-solid fa-clock"></i> Time\'s Up!</div>'
      );
    }

    setTimeout(() => {
      this.currentQuestionIndex++;

      if (this.currentQuestionIndex < this.totalQuestions) {
        this.showQuestion();
      } else {
        this.showResults();
      }

    }, 1000);
  }

  showResults() {
    this.clearTimer();

    const percentage = Math.round((this.score / this.totalQuestions) * 100);

    this.questionsContainer.innerHTML = `
      <section class="game-card results-card">

        <div class="results-trophy">
          ${percentage >= 70 ? "🏆" : "🎮"}
        </div>

        <h2 class="results-title">Quiz Complete!</h2>

        <p class="results-score-display">
          ${this.score}/${this.totalQuestions}
        </p>

        <p class="results-percentage">
          ${percentage}% Accuracy
        </p>

        <p class="error-message">
          Well done, ${this.escapeHTML(this.playerName)}!
        </p>

        <div class="action-buttons">
          <button class="btn-restart" id="playAgain">
            <i class="fa-solid fa-rotate-right"></i> Play Again
          </button>
        </div>

      </section>
    `;

    document.getElementById("playAgain").addEventListener("click", () => {
      this.questionsContainer.innerHTML = "";
      this.setupForm.classList.remove("hidden");
      this.playerNameInput.focus();
    });
  }

  showFormError(message) {
    this.questionsContainer.innerHTML = `
      <div class="form-error">
        <i class="fa-solid fa-circle-exclamation"></i>
        ${this.escapeHTML(message)}
      </div>
    `;

    this.questionsNumberInput.focus();
  }

  showError(message) {
    this.questionsContainer.innerHTML = `
      <section class="game-card error-card">

        <div class="error-icon">
          <i class="fa-solid fa-triangle-exclamation"></i>
        </div>

        <h3 class="error-title">Oops! Something went wrong</h3>

        <p class="error-message">
          ${this.escapeHTML(message)}
        </p>

        <button class="btn-play" id="retryQuiz">
          <i class="fa-solid fa-rotate-right"></i> Try Again
        </button>

        <button class="btn-restart" id="backToSetup">
          Back
        </button>

      </section>
    `;

    document.getElementById("retryQuiz").addEventListener("click", () => {
      this.startGame();
    });

    document.getElementById("backToSetup").addEventListener("click", () => {
      this.questionsContainer.innerHTML = "";
      this.setupForm.classList.remove("hidden");
    });
  }

  clearTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }
}

new QuizGame();