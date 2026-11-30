/* 소리 점검 (2026-11-30) — public/sound-check.html. 앱 코드와 따로, 소리를 내는 여러 방법을 하나씩 시험해 결과를 화면에 */
(function () {
  'use strict';
  /** 앱의 [소리로 듣기]와 같은 파일 (일본어 "감사합니다") */
  var CLIP = '/phrases/ja-1a4b6569.mp3';

  function out(id, text, cls) {
    var el = document.getElementById('out-' + id);
    el.textContent = text;
    el.className = 'out' + (cls ? ' ' + cls : '');
  }
  function errText(e) {
    return (e && e.name ? e.name + ': ' : '') + (e && e.message ? e.message : String(e));
  }

  /** 재생이 시작된 뒤 1.5초 동안 실제로 시간이 흐르는지 */
  function watch(id, audio, label) {
    var t0 = Date.now();
    setTimeout(function () {
      out(
        id,
        label +
          '\n재생 위치 ' +
          audio.currentTime.toFixed(2) +
          '초 / 길이 ' +
          (isFinite(audio.duration) ? audio.duration.toFixed(2) : '?') +
          '초' +
          '\n멈춤 ' +
          audio.paused +
          ' · 음소거 ' +
          audio.muted +
          ' · 음량 ' +
          audio.volume +
          ' · 준비 단계 ' +
          audio.readyState +
          (audio.error ? '\n오류 코드 ' + audio.error.code : '') +
          '\n(' +
          (Date.now() - t0) +
          'ms 뒤)',
        audio.currentTime > 0 ? 'ok' : 'bad',
      );
    }, 1500);
  }

  function playElement(id, src, label) {
    var a = new Audio(src);
    window.__checkAudio = a;
    var p = a.play();
    if (!p) {
      out(id, '재생 요청 결과 없음 (오래된 브라우저)', 'bad');
      return;
    }
    p.then(
      function () {
        out(id, label + ' — 재생 시작됨, 확인 중', 'ok');
        watch(id, a, label + ' — 재생 시작됨');
      },
      function (e) {
        out(id, label + ' — 재생 실패\n' + errText(e), 'bad');
      },
    );
  }

  var ctx = null;
  var tests = {
    beep: function () {
      playElement('beep', '/sound-check-beep.wav', '기본 삑 소리');
    },
    element: function () {
      playElement('element', CLIP, '회화 소리 (주소로)');
    },
    webaudio: function () {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return out('webaudio', 'Web Audio 없음', 'bad');
        ctx = ctx || new AC();
        var resumed = ctx.resume();
        out('webaudio', '받는 중', '');
        Promise.resolve(resumed)
          .then(function () {
            return fetch(CLIP);
          })
          .then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.arrayBuffer();
          })
          .then(function (data) {
            return new Promise(function (ok, bad) {
              ctx.decodeAudioData(data, ok, bad);
            });
          })
          .then(function (buffer) {
            var src = ctx.createBufferSource();
            src.buffer = buffer;
            src.connect(ctx.destination);
            src.start();
            out(
              'webaudio',
              '재생 시작됨 — 길이 ' + buffer.duration.toFixed(2) + '초 · 상태 ' + ctx.state,
              ctx.state === 'running' ? 'ok' : 'bad',
            );
          })
          .catch(function (e) {
            out('webaudio', '실패\n' + errText(e), 'bad');
          });
      } catch (e) {
        out('webaudio', '실패\n' + errText(e), 'bad');
      }
    },
    speech: function () {
      var s = window.speechSynthesis;
      if (!s || typeof SpeechSynthesisUtterance === 'undefined')
        return out('speech', '읽기 기능 없음', 'bad');
      var voices = s.getVoices();
      var ja = voices.filter(function (x) {
        return /^ja/i.test(x.lang);
      });
      var u = new SpeechSynthesisUtterance('ありがとうございます');
      u.lang = 'ja-JP';
      if (ja[0]) u.voice = ja[0];
      u.onstart = function () {
        out('speech', '읽기 시작됨 — 목소리 ' + (ja[0] ? ja[0].name : '기본'), 'ok');
      };
      u.onerror = function (e) {
        out('speech', '읽기 실패: ' + e.error, 'bad');
      };
      if (s.speaking) s.cancel();
      s.speak(u);
      out(
        'speech',
        '읽기 요청함 — 전체 목소리 ' + voices.length + '개, 일본어 ' + ja.length + '개',
        '',
      );
    },
  };

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button[data-test]');
    if (b) tests[b.getAttribute('data-test')]();
  });

  // 기기 정보
  var a = document.createElement('audio');
  var info = [
    '브라우저: ' + navigator.userAgent,
    'mp3 재생 가능: ' + (a.canPlayType('audio/mpeg') || '아니오'),
    '홈 화면 앱으로 열림: ' +
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches
        ? '예'
        : '아니오'),
    '서비스 워커가 맡음: ' +
      (navigator.serviceWorker && navigator.serviceWorker.controller ? '예' : '아니오'),
  ];
  var env = document.getElementById('env');
  env.textContent = info.join('\n');
  if (window.caches) {
    caches
      .open('tp-phrases')
      .then(function (c) {
        return c.keys();
      })
      .then(function (keys) {
        info.push('받아 둔 회화 소리: ' + keys.length + '개');
        return caches.open('tp-phrases').then(function (c) {
          return c.match(CLIP);
        });
      })
      .then(function (hit) {
        info.push('시험 파일 받아 둠: ' + (hit ? '예' : '아니오'));
        env.textContent = info.join('\n');
      })
      .catch(function (e) {
        info.push('저장소 오류: ' + errText(e));
        env.textContent = info.join('\n');
      });
  } else {
    info.push('저장소(Cache Storage) 없음');
    env.textContent = info.join('\n');
  }
})();
