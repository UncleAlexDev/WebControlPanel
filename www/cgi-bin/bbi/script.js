
let refreshStatusInterval = null;
let refreshTelemetryInterval = null;
let refreshSystemStatusInterval = null;
let refreshProtocolInterval = null;
let currentMode = "ATLAS";

function message_no_answer(err)
{
    msg = "Нет ответа";
    console.info("AJAX: No answer:", err);
    message(msg + "\n" + err.message, 'error', 15000);
}

function check_500_status(status)
{
    if (!status) return 0;
    const arr = status.trim().split(/\s+/);
    const code = arr[0];
    if (code === 'ERR_500') {
        let mess = '';
        let idx = 1;
        while(arr[idx]) {
            mess += arr[idx] + ' ';
            idx++;
        }
        if (!mess) mess = code;
        message("Системная ошибка\n\n[" + mess.trim() + "]", 'error');
        console.error(mess);
        return 0;
    } 
    return code;
}

function settings_updated(result)
{
    const code = check_500_status(result);
    if (code == 0) {
        return 0;
    }
    if (code === 'SUCCESS') {
        message("Настройки обновлены", "info");
        return 1;
    }
    message("Ошибка при сохранении настроек\n\n[" + result + "]", 'error');
    return 0;
}

function switchView(viewName)
{
    document.querySelectorAll('.page-view').forEach(el => el.style.display = 'none');
    document.querySelectorAll('.sidebar a').forEach(el => el.classList.remove('active'));

    if (viewName === 'telemetry') {
        ['atlas', 'sara2', 'siu'].forEach(mode => {
            const el = document.getElementById(`view_${viewName}_${mode}`);
            if (el) {
                el.style.display = (mode === MODE) ? 'block' : 'none';
            } else {
                console.error("Ошибка: не найден блок страницы с ID:", `view_${viewName}_${mode}`);
            }
        });

        let el = document.getElementById(`view_${viewName}_${MODE.toLowerCase()}`);
        if (el) {
            el.style.display = 'block';
        } else {
            console.warn("Ошибка: не найден блок страницы с ID: ", `view_${viewName}_${MODE.toLowerCase()}`);
        }

    } else {
        let el = document.getElementById('view_' + viewName);
        if (el) {
            el.style.display = 'block';
        } else {
            console.warn("Ошибка: не найден блок страницы с ID: view_" + viewName);
        }
        el = document.getElementById('menu_' + viewName);
        if (el) {
            el.classList.add('active');
        } else {
            console.warn("Ошибка: не найден элемент меню с ID: menu_" + viewName);
        }
    }

    clearInterval(refreshStatusInterval);
    clearInterval(refreshTelemetryInterval);
    clearInterval(refreshSystemStatusInterval);
    clearInterval(refreshProtocolInterval);

    if (viewName === 'status') {
        loadStatus();
        refreshStatusInterval = setInterval(loadStatus, 5000);

    } else if (viewName === 'atlascfg') {
        loadAtlasConfig();

    } else if (viewName === 'sara2cfg') {
        loadSara2Config();

    } else if (viewName === 'siucfg') {
        loadSIUConfig();

    } else if (viewName === 'adccfg') {
        loadADCConfig();

    } else if (viewName === 'witscfg') {
        loadWitsConfig();

    } else if (viewName === 'network') {
        loadNetworkConfig();

    } else if (viewName === 'services') {
        loadSystemServices();

    } else if (viewName === 'misc') {
        loadMiscConfig();

    } else if (viewName === 'bbimode') {
        loadBBIMode();

    } else if (viewName === 'telemetry') {
        loadTelemetry();
        refreshTelemetryInterval = setInterval(loadTelemetry, 1000);

    } else if (viewName === 'protocol') {
        loadProtocol();
        refreshProtocolInterval = setInterval(loadProtocol, 10000);

    } else if (viewName === 'updates') {
        loadVersions();

    } else if (viewName === 'reboot') {
        ;

    } else {
        console.info('505: unregistered view name: ' + viewName);
    }
}

function toggleMenuCollapse()
{
    const submenu = document.getElementById('syscfg_submenu');
    const arrow = document.getElementById('menu_arrow');
    
    if (submenu.style.display === 'none') {
        submenu.style.display = 'block';
        arrow.innerText = '▼';
    } else {
        submenu.style.display = 'none';
        arrow.innerText = '►';
    }
}

function triggerAction(actionUrl) {
      if (actionUrl === 'api_action_reboot' && !confirm("Перезагрузить устройство?")) {
          return;
      }

      if (actionUrl) {
          const el = document.getElementById('lbl_status');
          el.style.backgroundColor = '#fff3cd'; /* Мягкий желтый цвет предупреждения */
          el.style.color = '#856404';
          el.style.borderColor = '#ffeeba';

          if (actionUrl === 'api_action_restart') {
              el.innerText = 'Перезапуск...';
          } else if (actionUrl === 'api_action_start') {
              el.innerText = 'Запуск...';
          } else if (actionUrl === 'api_action_stop') {
              el.innerText = 'Остановка...';
          } else if (actionUrl === 'api_action_reboot') {
              el.innerText = 'Перезагрузка...';
          } else {
              el.innerText = 'WAIT';
          }
          const el2 = document.getElementById('lbl_status2');
          if (el2) {
            el2.innerText = el.innerText;
          }
      }

      document.getElementById('lbl_error2').style.display = 'none';
 
      if (actionUrl !== 'api_action_reboot') {
          message_action("Действие выполняется...", "info", 3000);
      }

      fetch('?' + actionUrl)
          .then(response => response.text())
          .then(result => {
                const ok = check_500_status(result)
                if (!ok) return;
                if (ok === 'REBOOTING') {
                    let waiting_sec = 30
                    let waiting_ms = waiting_sec * 1000;
                    style="background: #fff3cd; color: #856404; border: 1px solid #ffeeba;"
                    message("Система уходит в перезагрузку\n\nСтраница обновится автоматически\nчерез " +
                        waiting_sec + " секунд", "info", waiting_ms, style);
                    setTimeout(() => window.location.reload(), waiting_ms);
                } else {
                    loadStatus();
                }
          })
         .catch(err => {
            message_no_answer(err);
         })
}

function loadStatus()
{
  fetch('?api_get_status')
        .then(response => {
            if (!response.ok) {
                throw new Error("Системная ошибка\n\nServer error: " + response.status);
            }
            return response.json();
        })
        .then(data => {
            message_close();
            currentMode = data.mode;
            document.getElementById('lbl_time'     ).innerHTML = data.time;
            document.getElementById('lbl_sysuptime').innerText = data.sysuptime;
            document.getElementById('lbl_serial'   ).innerText = data.serial;
            document.getElementById('lbl_ip'       ).innerText = data.ipadr;
            document.getElementById('lbl_system'   ).innerHTML = data.system + '<br>' + data.osname;
            document.getElementById('lbl_fmwver'   ).innerHTML = data.fmwver;
            document.getElementById('lbl_tasks'    ).innerHTML = data.tasks || "Нет активных процессов";
            document.getElementById('lbl_systemip' ).innerText = 'IP: ' + data.ipadr;

            let allver;
            if (data.app1ver.length > 0) {
                allver = data.app1ver;
            }
            if (data.app2ver.length > 0) {
                allver += "<br>" + data.app2ver;
            }
            if (data.app3ver.length > 0) {
                allver += "<br>" + data.app3ver;
            }
            document.getElementById('lbl_app').innerHTML = allver;

            const btnStartRestart = document.getElementById('btn_start_restart');
            const el = document.getElementById('lbl_status');
            el.innerText = data.status.trim();
            if (data.status === 'RUN') {
                el.style.backgroundColor = '#e2f0d9';
                el.style.color = '#155724';
                el.style.borderColor = '#c3e6cb';
                btnStartRestart.innerText = 'Перезапустить';
                btnStartRestart.setAttribute('onclick', "triggerAction('api_action_restart')");
                btnStartRestart.style.backgroundColor = '#17a2b8'; /* цвет сине-зеленый */
                btnStartRestart.style.borderColor = '#117a8b';
            } else {
                el.style.backgroundColor = '#f8d7da';
                el.style.color = '#721c24';
                el.style.borderColor = '#f5c6cb';
                btnStartRestart.innerText = 'Запустить';
                btnStartRestart.setAttribute('onclick', "triggerAction('api_action_start')");
                btnStartRestart.style.backgroundColor = '#007bff'; /* стандартный синий цвет */
                btnStartRestart.style.borderColor = '#0069d9';
            }

            const status = data.status ? ' ' + data.status.trim() : '';
            const title = document.title.replace(/^\[(\d+)[^\]]*\]/, `[$1${status}]`);
            document.title = title;


            const el2 = document.getElementById('lbl_status2');
            if (el2) {
                el2.innerText = el.innerText;
                el2.style.backgroundColor = el.style.backgroundColor;
                el2.style.color = el.style.color;
                el2.style.borderColor = el.style.borderColor;
            }

            send_error = false;
            for (let i = 1; i <= 3; i++) {
                const raw = data['sendstatus' + i] ? data['sendstatus' + i].replace(/[\r\n]+/g, '') : '';
                if (!raw) {
                    continue;
                }
                const arr = raw.split(';');
                const ip_addr = arr[0].trim() || '';
                if (!ip_addr) {
                    continue;
                }
                const port1 = arr[1] ? arr[1].trim() : '0';
                if (port1 && port1 != 0) {
                    send_error = arr[2].trim() ? true : false;
                    if (send_error) break;
                }
                const port2 = arr[3] ? arr[3].trim() : '0';
                if (port2 && port2 != 0) {
                    send_error = arr[4].trim() ? true : false;
                    if (send_error) break;
                }
            }
            document.getElementById('lbl_error2').style.display = send_error ? 'block' : 'none';
      })
      .catch(err => {
            message_no_answer(err);
      })
}

// Запрос для получения версий
function loadVersions()
{
    const app = document.getElementById('version_app');
    const wcp = document.getElementById('version_wcp');
    const fmw = document.getElementById('version_fmw');
    if (!app || !wcp || !fmw) return;

    app.classList.add('version-loading');
    wcp.classList.add('version-loading');
    fmw.classList.add('version-loading');

    fetch("?action=api_get_versions")
        .then(response => {
            if (!response.ok) {
                throw new Error("Системная ошибка\n\n" + response.status);
            }
            return response.json();
        })
        .then(data => {
            message_close();
            app.innerHTML = data.app_ver ? data.app_ver : "-";
            wcp.innerHTML = data.wcp_ver ? data.wcp_ver : "-";
            fmw.innerHTML = data.fmw_ver ? data.fmw_ver : "-";
        })
        .catch(err => {
            console.error("Не удалось определить версии: ", err);
            const errMsg = "<span style='color: red;'>[ошибка: " + err + "]</span>";
            app.innerHTML = errMsg;
            wcp.innerHTML = errMsg;
            fmw.innerHTML = errMsg;
        })
        .finally(() => {
            app.classList.remove('version-loading');
            wcp.classList.remove('version-loading');
            fmw.classList.remove('version-loading');
        });
}

function loadNetworkConfig() {
    fetch('?api_get_network')
        .then(response => {
            if (!response.ok) {
                throw new Error("Системная ошибка\n\n" + response.status);
            }
            return response.json();
        })
        .then(data => {
            message_close();
            const MAC_PREFIX = "00:0a:35:"; // Xilinx
            let mac = (data.mac || "").toLowerCase().trim();
            if (mac.startsWith(MAC_PREFIX)) {
                document.getElementById('input_net_mac').value = mac.slice(MAC_PREFIX.length);
            } else {
                message("Некорректный MAC-адрес устройства\nРазрешены только устройства Xilinx (префикс 00:0a:35)\n", 'error', 10000);
                document.getElementById('input_net_mac').value = "";
            }
    
            document.getElementById('input_net_ip').value = data.ip || "";
            document.getElementById('input_net_mask').value = data.msk || "";
            document.getElementById('input_net_gateway').value = data.gw || "";
        })
        .catch(err => {
            message_no_answer(err);
        })
}

function saveNetworkConfig(event)
{
    event.preventDefault(); /* Мгновенно предотвращает стандартную отправку */

    const form = document.getElementById('configFormNetwork');
    const submitBtn = form.querySelector('button[type="submit"]');
    const cancelBtn = document.getElementById('btn_network_cancel');

    const mac_field = document.getElementById('input_net_mac').value.trim();
    if (mac_field.length < 8) {
        message("MAC-адрес не заполнен полностью", 'error', 5000);
        return;
    }
    const mac = "00:0a:35:" + mac_field;
    document.getElementById('input_net_mac_full').value = mac;

    if (submitBtn) {
        const currentWidth = submitBtn.getBoundingClientRect().width;
        submitBtn.style.width = currentWidth + 'px';
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner"></span>Сохранение...';
        submitBtn.style.opacity = "0.74";
    }
    if (cancelBtn) cancelBtn.disabled = true;

    const formData = new URLSearchParams(new FormData(form));

    fetch('?api_save_network', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString()
    })
    .then(response => response.text())
    .then(result => {
        settings_updated(result);
    })
    .catch(err => {
        message_no_answer(err);
    })
    .finally(() => {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerText = "Сохранить изменения";
            submitBtn.style.opacity = "1";
            submitBtn.style.width = '';
        }
        if (cancelBtn) cancelBtn.disabled = false;
    });
}

function loadSystemServices()
{
    fetch('?api_get_services')
        .then(response => {
            if (!response.ok) {
                throw new Error("Системная ошибка\n\nServer error: " + response.status);
            }
            return response.json();
        })
        .then(data => {
            message_close();
            document.getElementById('input_ssh').value  = data.ssh  || '—';
            document.getElementById('input_ftp').value  = data.ftp  || '—';
            document.getElementById('input_http').value = data.http || '—';
        })
        .catch(err => {
            message_no_answer(err);
        })
}

function saveSystemServices(event)
{
    event.preventDefault();

    const form = document.getElementById('configFormSysServices');
    const submitBtn = form.querySelector('button[type="submit"]');
    const cancelBtn = document.getElementById('btn_services_cancel');

    if (submitBtn) {
        const currentWidth = submitBtn.getBoundingClientRect().width;
        submitBtn.style.width = currentWidth + 'px';
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner"></span>Сохранение...';
        submitBtn.style.opacity = "0.74";
    }
    if (cancelBtn) cancelBtn.disabled = true;

    const formData = new URLSearchParams(new FormData(form));

    fetch('?api_save_services', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString()
    })
    .then(response => response.text())
    .then(result => {
        settings_updated(result);
    })
    .catch(err => {
        message_no_answer(err);
    })
    .finally(() => {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerText = "Сохранить изменения";
            submitBtn.style.opacity = "1";
            submitBtn.style.width = '';
        }
        if (cancelBtn) cancelBtn.disabled = false;
    });
}

function loadMiscConfig()
{
    fetch('?api_get_misc_config')
        .then(response => {
            if (!response.ok) {
                throw new Error("Системная ошибка\n\nServer error: " + response.status);
            }
            return response.json();
        })
        .then(data => {
            message_close();
            document.getElementById('input_serno').value = data.serno || '—';
            document.getElementById('input_lang').value  = data.lang  || '—';
        })
        .catch(err => {
            message_no_answer(err);
        })
}

function saveMiscConfig(event)
{
    event.preventDefault();

    const form = document.getElementById('configFormSerialNo');
    const submitBtn = form.querySelector('button[type="submit"]');
    const cancelBtn = document.getElementById('btn_misc_cancel');

    if (submitBtn) {
        const currentWidth = submitBtn.getBoundingClientRect().width;
        submitBtn.style.width = currentWidth + 'px';
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner"></span>Сохранение...';
        submitBtn.style.opacity = "0.74";
    }
    if (cancelBtn) cancelBtn.disabled = true;

    const formData = new URLSearchParams(new FormData(form));

    fetch('?api_save_misc_config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString()
    })
    .then(response => response.text())
    .then(result => {
        settings_updated(result);
    })
    .catch(err => {
        message_no_answer(err);
    })
    .finally(() => {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerText = "Сохранить изменения";
            submitBtn.style.opacity = "1";
            submitBtn.style.width = '';
        }
        if (cancelBtn) cancelBtn.disabled = false;
    });
}

const CHART_ZERO_STORAGE_KEY = 'sara2_chart_from_zero';
const lastChartData = {};

function applySingleChartVisibility(canvasId, isVisible) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    canvas.style.display = isVisible ? 'block' : 'none';

    // При включении графика сразу отрисовываем его из кэша, не дожидаясь следующего тика
    if (isVisible && lastChartData[canvasId]) {
        const item = lastChartData[canvasId];
        drawChart(canvasId, item.data, item.title, item.color, item.opts);
    }
}

function onSingleChartToggle(checkbox) {
    const targetId = checkbox.getAttribute('data-target');
    if (!targetId) return;

    localStorage.setItem('vis_' + targetId, checkbox.checked ? '1' : '0');
    applySingleChartVisibility(targetId, checkbox.checked);
}

// Восстанавливаем видимость каждого графика и состояние масштаба от нуля при загрузке страницы
document.addEventListener('DOMContentLoaded', () => {
    const chkZero = document.getElementById('chk_chart_zero');
    if (chkZero) {
        chkZero.checked = (localStorage.getItem(CHART_ZERO_STORAGE_KEY) === '1');
    }

    document.querySelectorAll('.chk-chart-toggle').forEach(chk => {
        const targetId = chk.getAttribute('data-target');
        const saved = localStorage.getItem('vis_' + targetId);
        const isVisible = (saved !== '0'); // по умолчанию включено
        chk.checked = isVisible;
        applySingleChartVisibility(targetId, isVisible);
    });
});

function getMetricsParts(rawVal, opts, isDiff = false) {
    const adcScale = parseFloat(opts.adcScale) || 0;
    const slope    = parseFloat(opts.slope)    || 0;
    const offset   = parseFloat(opts.offset)   || 0;
    const zeroVolt = parseFloat(opts.zeroVolt) || 0;
    const unit     = opts.unit || 'Pa';

    const intVal = Math.round(rawVal);
    const hexStr = (intVal < 0 ? '-' : '') + Math.abs(intVal).toString(16).toUpperCase().padStart(6, '0');
    const volts  = rawVal * adcScale;
    const voltStr = volts.toFixed(6) + ' V';

    const phys = isDiff
        ? (volts * slope)
        : ((volts - zeroVolt) * slope + offset);
    const physStr = `${phys.toFixed(0)} ${unit}`;

    return { hexStr, voltStr, physStr };
}

function formatAlignedPair(maxParts, minParts) {
    const hexW  = Math.max(maxParts.hexStr.length,  minParts.hexStr.length);
    const voltW = Math.max(maxParts.voltStr.length, minParts.voltStr.length);
    const physW = Math.max(maxParts.physStr.length, minParts.physStr.length);

    const maxText = `${maxParts.hexStr.padStart(hexW, ' ')} | ${maxParts.voltStr.padStart(voltW, ' ')} | ${maxParts.physStr.padStart(physW, ' ')}`;
    const minText = `${minParts.hexStr.padStart(hexW, ' ')} | ${minParts.voltStr.padStart(voltW, ' ')} | ${minParts.physStr.padStart(physW, ' ')}`;

    return { maxText, minText };
}

function drawChart(canvasId, data, title = '', color = '#007bff', opts = {}) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || !Array.isArray(data) || data.length === 0) return;

    lastChartData[canvasId] = { data, title, color, opts };

    const adcScale = parseFloat(opts.adcScale) || 0;
    const chk = document.getElementById('chk_chart_zero');
    const fromZero = chk ? chk.checked : (localStorage.getItem(CHART_ZERO_STORAGE_KEY) === '1');

    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    if (w === 0 || h === 0) return;

    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const padLeft   = 74;
    const padRight  = 12;
    const padTop    = 40;
    const padBottom = 24;

    const plotW = w - padLeft - padRight;
    const plotH = h - padTop - padBottom;
    if (plotW <= 0 || plotH <= 0) return;

    ctx.clearRect(0, 0, w, h);

    // Экстремумы и размах
    const dataMin = Math.min(...data);
    const dataMax = Math.max(...data);
    const peakToPeak = dataMax - dataMin;

    let min = fromZero ? Math.min(0, dataMin) : dataMin;
    let max = fromZero ? Math.max(0, dataMax) : dataMax;

    if (max === min) {
        max += 1;
        min = fromZero ? 0 : min - 1;
    } else {
        // Добавляем 6% запаса, чтобы линия сигнала не прилипала к верхней/нижней рамке сетки
        const margin = (max - min) * 0.06;
        if (fromZero) {
            if (dataMax >= 0) max += margin;
            if (dataMin < 0)  min -= margin;
        } else {
            max += margin;
            min -= margin;
        }
    }

    const stepX = plotW / (data.length - 1);
    const scaleY = plotH / (max - min);

    // 1. Горизонтальная сетка и деления оси Y (6 знаков в Вольтах)
    const yTicks = 4;
    ctx.font = '10px monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    for (let i = 0; i <= yTicks; i++) {
        const frac = i / yTicks;
        const y = padTop + plotH * (1 - frac);
        const rawVal = min + (max - min) * frac;
        const voltVal = rawVal * adcScale;

        ctx.strokeStyle = (i === 0) ? '#999' : '#eee';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padLeft, y);
        ctx.lineTo(w - padRight, y);
        ctx.stroke();

        ctx.fillStyle = '#555';
        ctx.fillText(voltVal.toFixed(6) + 'V', padLeft - 6, y);
    }

    // 2. Вертикальная сетка и деления оси X (отсчёты)
    const xTicks = 5;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    for (let i = 0; i <= xTicks; i++) {
        const idx = Math.round((data.length - 1) * (i / xTicks));
        const x = padLeft + idx * stepX;

        ctx.strokeStyle = (i === 0) ? '#999' : '#eee';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, padTop);
        ctx.lineTo(x, padTop + plotH);
        ctx.stroke();

        ctx.fillStyle = '#555';
        ctx.fillText(String(idx), x, padTop + plotH + 5);
    }

    // Нулевая пунктирная линия в режиме Full scale
    if (fromZero && min < 0 && max > 0) {
        const zeroY = padTop + plotH - (0 - min) * scaleY;
        ctx.strokeStyle = '#bbb';
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(padLeft, zeroY);
        ctx.lineTo(w - padRight, zeroY);
        ctx.stroke();
        ctx.setLineDash([]);
    }

    // 3. Линия сигнала
    ctx.save();
    ctx.beginPath();
    ctx.rect(padLeft, padTop, plotW, plotH);
    ctx.clip();

    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < data.length; i++) {
        const x = padLeft + i * stepX;
        const y = padTop + plotH - (data[i] - min) * scaleY;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    // 4. Компактная шапка с табличным выравниванием Max и Min:
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#333';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(title, padLeft, 16);

    const ppParts  = getMetricsParts(peakToPeak, opts, true);
    const maxParts = getMetricsParts(dataMax, opts, false);
    const minParts = getMetricsParts(dataMin, opts, false);

    const ppText = `${ppParts.hexStr} | ${ppParts.voltStr} | ${ppParts.physStr}`;
    const { maxText, minText } = formatAlignedPair(maxParts, minParts);

    ctx.fillStyle = '#444';
    ctx.font = '11px monospace';

    // Строка 1 справа: Max
    ctx.textAlign = 'right';
    ctx.fillText(`Max: [${maxText}]`, w - padRight, 16);

    // Строка 2 слева: P-P
    ctx.textAlign = 'left';
    ctx.fillText(`P-P: [${ppText}]`, padLeft, 32);

    // Строка 2 справа: Min (ровно под Max)
    ctx.textAlign = 'right';
    ctx.fillText(`Min: [${minText}]`, w - padRight, 32);
    ctx.textAlign = 'left';
}

function clear_telemetry_fields()
{
    // ATLAS
    document.getElementById('fld_appuptime').innerHTML = "-";
    document.getElementById('fld_enc1'     ).innerHTML = "-";
    document.getElementById('fld_enc2'     ).innerHTML = "-";
    document.getElementById('fld_ch1avrgv' ).innerHTML = "-";
    document.getElementById('fld_ch2avrgv' ).innerHTML = "-";
    document.getElementById('fld_ch3avrgv' ).innerHTML = "-";
    document.getElementById('fld_ch4avrgv' ).innerHTML = "-";
    document.getElementById('fld_sentok'   ).innerHTML = "-";
    document.getElementById('fld_senterr'  ).innerHTML = "-";
    document.getElementById('fld_witsok'   ).innerHTML = "-";
    document.getElementById('fld_witserr'  ).innerHTML = "-";
    document.getElementById('fld_dptdelay' ).innerHTML = "-";
    document.getElementById('fld_swapch12' ).innerHTML = "-";

    // SARA2
    document.getElementById('fld_sara2_appuptime').innerHTML = "-";
    document.getElementById('fld_sara2_ch1').innerHTML = "-";
    document.getElementById('fld_sara2_ch2').innerHTML = "-";
    document.getElementById('fld_sara2_ch3').innerHTML = "-";
    document.getElementById('fld_sara2_bpos').innerHTML = "-";
    document.getElementById('fld_sara2_enc1').innerHTML = "-";
    document.getElementById('fld_sara2_enc2').innerHTML = "-";

    // SIU
    document.getElementById('fld_siu_appuptime').innerHTML = "-";
    document.getElementById('fld_siu_ch1').innerHTML = "-";
    document.getElementById('fld_siu_ch2').innerHTML = "-";
    document.getElementById('fld_siu_ch3').innerHTML = "-";
    document.getElementById('fld_siu_bpos').innerHTML = "-";
    document.getElementById('fld_siu_enc1').innerHTML = "-";
    document.getElementById('fld_siu_enc2').innerHTML = "-";

}

function telemetry_atlas(data)
{
    document.getElementById('fld_appuptime').innerHTML = data.appuptime ? data.appuptime : "-";
    document.getElementById('fld_enc1').innerHTML = data.enc1 ? data.enc1 : "-";
    document.getElementById('fld_enc2').innerHTML = data.enc2 ? data.enc2 : "-";

    str1 = ["-", "-", "-", "-"];
    str2 = ["-", "-", "-", "-"];
    str3 = ["-", "-", "-", "-"];

    str1[0] = data.ch1avrg  ? data.ch1avrg  : "-";
    str2[0] = data.ch1avrgv ? data.ch1avrgv : "-";
    str3[0] = data.ch1avrgp ? data.ch1avrgp : "-";

    str1[1] = data.ch2avrg  ? data.ch2avrg  : "-";
    str2[1] = data.ch2avrgv ? data.ch2avrgv : "-";
    str3[1] = data.ch2avrgp ? data.ch2avrgp : "-";

    str1[2] = data.ch3avrg  ? data.ch3avrg  : "-";
    str2[2] = data.ch3avrgv ? data.ch3avrgv : "-";
    str3[2] = data.ch3avrgp ? data.ch3avrgp : "-";

    str1[3] = data.ch4avrg  ? data.ch4avrg  : "-";
    str2[3] = data.ch4avrgv ? data.ch4avrgv : "-";
    str3[3] = data.ch4avrgp ? data.ch4avrgp : "-";

    const ln1 = Math.max(...str1.map(str => str.length)); 

    str1 = str1.map(str => {
      return str.padStart(ln1, '\u00A0');
    });

    const ln2 = Math.max(...str2.map(str => str.length)); 
    str2 = str2.map(str => {
      return str.padStart(ln2, '\u00A0');
    });

    const ln3 = Math.max(...str3.map(str => str.length)); 
    str3 = str3.map(str => {
      return str.padStart(ln3, '\u00A0');
    });

    document.getElementById('fld_ch1avrgv' ).innerHTML = str1[0] + " &nbsp; " + str2[0] + "&nbsp; " + str3[0];
    document.getElementById('fld_ch2avrgv' ).innerHTML = str1[1] + " &nbsp; " + str2[1] + "&nbsp; " + str3[1];
    document.getElementById('fld_ch3avrgv' ).innerHTML = str1[2] + " &nbsp; " + str2[2] + "&nbsp; " + str3[2];
    document.getElementById('fld_ch4avrgv' ).innerHTML = str1[3] + " &nbsp; " + str2[3] + "&nbsp; " + str3[3];

    document.getElementById('fld_sentok'  ).innerHTML = data.sentok   ? data.sentok   : "-";
    document.getElementById('fld_senterr' ).innerHTML = data.senterr  ? data.senterr  : "-";
    document.getElementById('fld_witsok'  ).innerHTML = data.witsok   ? data.witsok   : "-";
    document.getElementById('fld_witserr' ).innerHTML = data.witserr  ? data.witserr  : "-";
    document.getElementById('fld_dptdelay').innerHTML = data.dptdelay ? data.dptdelay : "-";
    document.getElementById('fld_swapch12').innerHTML = data.swapch12 ? data.swapch12 : "-";

    // console.log(JSON.stringify(data));

    for (let i = 1; i <= 3; i++) {
        const raw = data['sendstatus' + i] ? data['sendstatus' + i].replace(/[\r\n]+/g, '') : '';

        if (raw) {
            const arr = raw.split(';');

            const fill_field_func = (id, value, isError) => {
                const field = document.getElementById(id);
                if (field) {
                    field.innerHTML = value.trim();
                    field.style.color = isError ? '#d32f2f' : '#888888';
                }
            };

            const parse_error_func = (ipaddr, port_idx, msg_idx) => {
                const port = arr[port_idx] ? arr[port_idx].trim() : '';
                const msg  = arr[msg_idx]  ? arr[msg_idx].trim()  : '';

                if (!msg) {
                    if (ipaddr && port && port != 0) {
                        return { text: `${port}:ok`, isError: false };
                    }
                    return { text: '', isError: false };
                }

                if (portport != 0) {
                    return { text: `${port}:${msg}`, isError: true };
                }
                return { text: msg, isError: true };
            };

            const ip_addr = arr[0] || '';
            const field = document.getElementById(`fld_addr${i}`);
            if (field) {
                field.innerHTML = ip_addr.trim();
                field.style.color = '';
            }

            const err1 = parse_error_func(ip_addr, 1, 2);
            fill_field_func(`fld_err${i}1`, err1.text, err1.isError);

            const err2 = parse_error_func(ip_addr, 3, 4);
            fill_field_func(`fld_err${i}2`, err2.text, err2.isError);
        }
    }
}

function telemetry_sara2(data)
{
    if (!data || typeof data !== 'object') {
        console.warn('[telemetry_sara2] Invalid or empty data:', data);
        return;
    }

    const padColumn = (arr) => {
        const safeArr = arr.map(v => String(v ?? '-'));
        return safeArr;
        //const maxLen = Math.max(...safeArr.map(s => s.length));
        //return safeArr.map(s => s.padStart(maxLen, '\u00A0'));
    };

    let col1 = padColumn([data.ch1_avg,      data.ch2_avg,      data.ch3_avg]);
    let col2 = padColumn([data.ch1_avg_v,    data.ch2_avg_v,    data.ch3_avg_v]);
    let col3 = padColumn([data.ch1_phys_avg, data.ch2_phys_avg, data.ch3_phys_avg]);

    document.getElementById('fld_sara2_ch1').innerHTML = 
        col1[0] + "&nbsp;" + 
        col2[0] + (data.ch1_avg_v_u ?? ' ') + "&nbsp;" + 
        col3[0] + (data.ch1_phys_avg_u ?? ' ');

    document.getElementById('fld_sara2_ch2').innerHTML = 
        col1[1] + "&nbsp;" + 
        col2[1] + (data.ch2_avg_v_u ?? ' ') + "&nbsp;" + 
        col3[1] + (data.ch2_phys_avg_u ?? ' ');
 
    document.getElementById('fld_sara2_ch3').innerHTML = 
        col1[2] + "&nbsp;" + 
        col2[2] + (data.ch3_avg_v_u ?? ' ') + "&nbsp;" + 
        col3[2] + (data.ch3_phys_avg_u ?? ' ');

    document.getElementById('fld_sara2_bpos').innerHTML = (data.bpos ?? '-') + (data.bpos_u ?? ' ');
    document.getElementById('fld_sara2_enc1').innerHTML = (data.enc1 ?? '-');
    document.getElementById('fld_sara2_enc2').innerHTML = (data.enc2 ?? '-');
    document.getElementById('fld_sara2_appuptime').innerHTML = data.appuptime ? data.appuptime : "-";

    const adcScale = parseFloat(data.adc_scale) || 0;
    
    if (Array.isArray(data.ch1)) {
        drawChart('sara2_chart1', data.ch1, 'Давление №1 (PS1)', '#007bff', {
            adcScale,
            slope:    data.ch1_slope,
            offset:   data.ch1_offset,
            zeroVolt: data.ch1_zero_volt,
            unit:     data.ch1_phys_avg_u || 'Pa'
        });
    }
    
    if (Array.isArray(data.ch2)) {
        drawChart('sara2_chart2', data.ch2, 'Давление №1 (PS2)', '#28a745', {
            adcScale,
            slope:    data.ch2_slope,
            offset:   data.ch2_offset,
            zeroVolt: data.ch2_zero_volt,
            unit:     data.ch2_phys_avg_u || 'Pa'
        });
    }

    if (Array.isArray(data.ch3)) {
        drawChart('sara2_chart3', data.ch3, 'Вес (HKLD)', '#28a745', {
            adcScale,
            slope:    data.ch3_slope,
            offset:   data.ch3_offset,
            zeroVolt: data.ch3_zero_volt,
            unit:     data.ch3_phys_avg_u || 'N'
        });
    }
}
    
function loadTelemetry()
{
    fetch('?api_get_telemetry')
        .then(async response => {
            if (!response.ok) {
                throw new Error("Системная ошибка\n\nServer error: " + response.status);
            }
            const text = await response.text();
            if (!text || text.trim() === '') {
                return null; // Сервис перезапускается, тело пустое — пропускаем тик
            }
            return JSON.parse(text);
        })
        .then(data => {
            if (!data || typeof data !== 'object') {
                clear_telemetry_fields();
                return;
            }

            message_close();

            if (data.mode === 'ATLAS') {
                telemetry_atlas(data)
            } else if (data.mode === 'SARA2') {
                telemetry_sara2(data)
            } else if (data.mode === 'SIU') {
                telemetry_atlas(data)
            }
        })
        .catch(err => {
            clear_telemetry_fields();
            message_no_answer(err);
        });
}


function loadProtocol()
{
    fetch('?api_get_protocol')
        .then(response => {
            if (!response.ok) {
                throw new Error("Системная ошибка\n\n" + response.status);
            }
            return response.json();
        })
        .then(data => {
            message_close();
            document.getElementById('log_file_lines').innerText = data.lines;
            document.getElementById('log_file_content').innerText = data.content;
        })
        .catch(err => {
            message_no_answer(err);
        })
}

function loadAtlasConfig()
{
    fetch('?api_get_atlas_config')
        .then(response => response.text())
        .then(data => {
            message_close();
            const form = document.getElementById('configFormAtlas');
            if (!form) return;

            const fields = ['host1','port11','port12','host2','port21','port22',
                            'host3','port31','port32','proto_ver', 'channels'];
            fields.forEach(f => {
                input = form.elements[f];
                if (input) { 
                    input.value = '';
                }
            });

            const lines = data.split('\n');
            lines.forEach(line => {
                let clean = line.trim();
                if (clean.startsWith('#') || !clean.includes('=')) return;

                let kv = clean.split('=');
                let key = kv[0].trim();
                let val = kv[1].split('#')[0].trim(); 
                let input = form.elements[key];
                if (input) { 
                    input.value = val;
                }
            });
        })
        .catch(err => {
            message_no_answer(err);
        })
}

function saveAtlasConfig(event)
{
    event.preventDefault();

    const formId = 'configFormAtlas';
    const form = document.getElementById(formId);
    if (!form) return;

    const submitBtn = form.querySelector('button[type="submit"]');

    /* Блокируется кнопка и запускается спиннер */
    let originalBtnHtml = "";
    if (submitBtn) {
        const currentWidth = submitBtn.getBoundingClientRect().width;
        submitBtn.style.width = currentWidth + 'px';
        originalBtnHtml = submitBtn.innerHTML;
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner"></span>Сохранение...';
        submitBtn.style.opacity = "0.74";
    }

    const formData = new URLSearchParams(new FormData(document.getElementById(formId)));

    fetch('?api_save_atlas_config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString()
    })
    .then(response => response.text())
    .then(result => {
        settings_updated(result);
    })
    .catch(err => {
        message_no_answer(err);
    })
    .finally(() => {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnHtml ? originalBtnHtml : "Сохранить изменения";
        submitBtn.style.opacity = "1";
        submitBtn.style.width = '';
      }
    });
}

function loadSara2Config()
{
    fetch('?api_get_sara2_config')
        .then(response => response.text())
        .then(data => {
            message_close();
            const lines = data.split('\n');
            const fields = ['ServerPort','BroadcastPort'];
            fields.forEach(f => { document.getElementById('input_'+f).value = ''; });

            lines.forEach(line => {
                let clean = line.trim();
                if (clean.startsWith('#') || !clean.includes('=')) return;

                let kv = clean.split('=');
                let key = kv[0].trim();
                let val = kv[1].split('#')[0].trim(); 
                let input = document.getElementById('input_' + key);
                if (input) input.value = val;

            });
        })
        .catch(err => {
            message_no_answer(err);
        })
}

function saveSara2Config(event)
{
    event.preventDefault();

    const formId = 'configFormSara2';
    const form = document.getElementById(formId);
    if (!form) return;

    const submitBtn = form.querySelector('button[type="submit"]');

    /* Блокируется кнопка и запускается спиннер */
    let originalBtnHtml = "";
    if (submitBtn) {
        const currentWidth = submitBtn.getBoundingClientRect().width;
        submitBtn.style.width = currentWidth + 'px';
        originalBtnHtml = submitBtn.innerHTML;
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner"></span>Сохранение...';
        submitBtn.style.opacity = "0.74";
    }

    const formData = new URLSearchParams(new FormData(document.getElementById(formId)));

    fetch('?api_save_sara2_config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString()
    })
    .then(response => response.text())
    .then(result => {
        settings_updated(result);
    })
    .catch(err => {
        message_no_answer(err);
    })
    .finally(() => {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnHtml ? originalBtnHtml : "Сохранить изменения";
        submitBtn.style.opacity = "1";
        submitBtn.style.width = '';
      }
    });
}


function loadSIUConfig()
{
    fetch('?api_get_aps_config')
        .then(response => response.text())
        .then(data => {
            message_close();
            const form = document.getElementById('configFormAPS');
            if (!form) return;

            const fields = ['ads_cmd_port', 'ads_data_port',
                            'ss_cmd_port',  'ss_dats_port',
                            'dtr_cmd_port', 'dtr_data_port',
                            'systemunits', 'decimal', 'channels'];
            fields.forEach(f => {
                input = form.elements[f];
                if (input) { 
                    input.value = '';
                }
            });

            const lines = data.split('\n');
            lines.forEach(line => {
                let str = line.trim();
                if (str.startsWith('#') || !str.includes('=')) return;

                let kv = str.split('=');
                let key = kv[0].trim();
                let val = kv[1].split('#')[0].trim(); 
                let input = form.elements[key];
                if (input) { 
                    input.value = val;
                }
            });
        })
        .catch(err => {
            message_no_answer(err);
        })
}

function saveAPSConfig(event)
{
    event.preventDefault();

    const formId = 'configFormAPS';
    const form = document.getElementById(formId);
    if (!form) return;

    const submitBtn = form.querySelector('button[type="submit"]');
    let originalBtnHtml = "";
    if (submitBtn) {
        const currentWidth = submitBtn.getBoundingClientRect().width;
        submitBtn.style.width = currentWidth + 'px';
        originalBtnHtml = submitBtn.innerHTML;
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner"></span>Сохранение...';
        submitBtn.style.opacity = "0.74";
    }

    const formData = new URLSearchParams(new FormData(document.getElementById(formId)));

    fetch('?api_save_aps_config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString()
    })
    .then(response => response.text())
    .then(result => {
        settings_updated(result);
    })
    .catch(err => {
        message_no_answer(err);
    })
    .finally(() => {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnHtml ? originalBtnHtml : "Сохранить изменения";
        submitBtn.style.opacity = "1";
        submitBtn.style.width = '';
      }
    });
}

function loadADCConfig()
{
    fetch('?api_get_adc_config')
        .then(response => response.text())
        .then(data => {
            message_close();
            const form = document.getElementById('configFormADC');
            if (!form) return;

            const fields = ['ref', 'scale'];
            fields.forEach(f => {
                input = form.elements[f];
                if (input) { 
                    input.value = '';
                }
            });

            const lines = data.split('\n');
            lines.forEach(line => {
                let str = line.trim();
                if (str.startsWith('#') || !str.includes('=')) return;

                let kv = str.split('=');
                let key = kv[0].trim();
                let val = kv[1].split('#')[0].trim(); 
                let input = form.elements[key];
                if (input) { 
                    input.value = val;
                }
            });


        })
        .catch(err => {
            message_no_answer(err);
        })
}

function saveADCConfig(event)
{
    event.preventDefault();

    const form = document.getElementById('configFormADC');
    if (!form) return;

    const submitBtn = form.querySelector('button[type="submit"]');

    /* Блокируется кнопка и запускается спиннер */
    let originalBtnHtml = "";
    if (submitBtn) {
        const currentWidth = submitBtn.getBoundingClientRect().width;
        submitBtn.style.width = currentWidth + 'px';
        originalBtnHtml = submitBtn.innerHTML;
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner"></span>Сохранение...';
        submitBtn.style.opacity = "0.74";
    }

    const formData = new URLSearchParams(new FormData(form));

    fetch('?api_save_adc_config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString()
    })
    .then(response => response.text())
    .then(result => {
        const ok = settings_updated(result);
        if (!ok) return;
        const arr = result.trim().split(/\s+/);
        const scale = arr[1];
        if (scale) {
            const input = form.elements['scale'];
            if (input) { 
                input.value = scale;
            }
        }
    })
    .catch(err => {
        message_no_answer(err);
    })
    .finally(() => {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnHtml ? originalBtnHtml : "Сохранить изменения";
        submitBtn.style.opacity = "1";
        submitBtn.style.width = '';
      }
    });
}

function loadWitsConfig()
{
    fetch('?api_get_wits_config')
        .then(response => response.text())
        .then(data => {
            message_close();
            const lines = data.split('\n');

            /* Массив всех возможных полей для обнуления */
            const fields = ['port', 'wellid', 'recid', 'ps1_code', 'ps2_code',
                            'hkld_code', 'enc1_code',  'enc2_code'];
            fields.forEach(f => { document.getElementById('input_'+f).value = ''; });

            lines.forEach(line => {
                let clean = line.trim();
                if (clean.startsWith('#') || !clean.includes('=')) return;

                let kv = clean.split('=');
                let key = kv[0].trim();
                let val = kv[1].split('#')[0].trim(); 
                switch (key) {
                    case 'port':      key='port';      break;
                    case 'rec01':     key='wellid';    break;
                    case 'rec03':     key='recid';     break;
                    case 'pressure1': key='ps1_code';  break;
                    case 'pressure2': key='ps2_code';  break;
                    case 'hookload':  key='hkld_code'; break;
                    case 'encoder1':  key='enc1_code'; break;
                    case 'encoder2':  key='enc2_code'; break;
                    default:
                        console.warn("Unknown key: ", key);
                        key='a5ebaca';
                        break;
                }
                let input = document.getElementById('input_' + key);
                if (input) input.value = val;
            });
        })
        .catch(err => {
            message_no_answer(err);
        })
}

function saveWitsConfig(event)
{
    event.preventDefault();

    const form = document.getElementById('configFormWits');
    if (!form) return;

    const submitBtn = form.querySelector('button[type="submit"]');

    /* Блокируется кнопка и запускается спиннер */
    let originalBtnHtml = "";
    if (submitBtn) {
        const currentWidth = submitBtn.getBoundingClientRect().width;
        submitBtn.style.width = currentWidth + 'px';
        originalBtnHtml = submitBtn.innerHTML;
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner"></span>Сохранение...';
        submitBtn.style.opacity = "0.74";
    }

    const formData = new URLSearchParams(new FormData(form));

    fetch('?api_save_wits_config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString()
    })
    .then(response => response.text())
    .then(result => {
        settings_updated(result);
    })
    .catch(err => {
        message_no_answer(err);
    })
    .finally(() => {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnHtml ? originalBtnHtml : "Сохранить изменения";
        submitBtn.style.opacity = "1";
        submitBtn.style.width = '';
      }
    });
}

// Синхронизация времени
function syncTime(button)
{
    button.disabled = true;

    const now = new Date();
    const YYYY = now.getFullYear();
    const MM   = String(now.getMonth() + 1).padStart(2, '0');
    const DD   = String(now.getDate()).padStart(2, '0');
    const hh   = String(now.getHours()).padStart(2, '0');
    const mm   = String(now.getMinutes()).padStart(2, '0');
    const ss   = String(now.getSeconds()).padStart(2, '0');

    const hostTimeStr = `${YYYY}${MM}${DD}${hh}${mm}.${ss}`;

    fetch(`?set_time=${hostTimeStr}`)
      .then(response => response.text())
      .then(updatedTime => {
          if (updatedTime.includes("ERR")) {
              message("Ошибка установки времени на устройстве", "info");
          } else {
              document.getElementById('lbl_time').innerHTML = updatedTime.trim();
          }
      })
      .catch(err => {
            message_no_answer(err);
      })
      .finally(() => {
          button.disabled = false;
      });
}

// Функция обновления времени браузера
function updateBrowserClock()
{
    const now = new Date();
    const dayNameRaw   = new Intl.DateTimeFormat('ru-RU', { weekday: 'long' }).format(now);
    const monthNameRaw = new Intl.DateTimeFormat('ru-RU', { month: 'short' }).format(now);
    const dayNum       = new Intl.DateTimeFormat('ru-RU', { day: 'numeric' }).format(now);
    const year         = new Intl.DateTimeFormat('ru-RU', { year: 'numeric' }).format(now);

    const hours   = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    const timeStr = `${hours}:${minutes}:${seconds}`;

    const dayName   = (dayNameRaw.charAt(0).toUpperCase() + dayNameRaw.slice(1)).replace('.', '');
    const monthName = (monthNameRaw.charAt(0).toUpperCase() + monthNameRaw.slice(1)).replace('.', '');
    /* Формат: Mon Jul 27 13:19:34 2026 */
    document.getElementById('lbl_date').innerHTML = `${dayName}, ${dayNum} ${monthName} ${year} &nbsp; ${timeStr}`;
}

function fileSelectionCancel(input, text)
{
    console.log(input.id + " - выбор файла отменен", text);
    if (!input) return;

    const button = input.parentNode.querySelector('.btn-updates');
    if (button) {
        button.innerHTML = text.trim();
        button.disabled = false;
    }
}

async function update_procedure(mode) {
    btn = document.getElementById('btn_' + mode);
    btn.disable = true;
    file_select = document.getElementById('input_file_' + mode);

    const currentWidth = btn.offsetWidth;
    btn.style.minWidth = currentWidth + 'px';
    const originalText = btn.innerText;

    console.log(btn.innerText);
    try {
        btn.innerText = 'Проверка системы...';
        const statusResponse = await fetch('?api_app_status');
        const appStatus = await statusResponse.text();
        if (appStatus.trim() === "RUNNING") {
            message("Необходимо остановить систему перед обновлением прошивки", 'error');
            return;
        }
        btn.innerText = 'Выбор файла...';
        if (file_select !== null) {
            file_select.click();
        }
    } catch (err) {
        btn.innerText = originalText;
        msg = "Ошибка в процедуре обновления";
        console.error(msg + ':', err);
        message(msg + "\n\n" + err, 'error');
    } finally {
        btn.disable = false;
        btn.innerText = originalText;
    }
}

async function uploadFile(input)
{
    if (input.files.length === 0) return;
    const file = input.files[0];

    const btn = input.parentNode.querySelector('.btn-updates');
    if (!btn) return;

    btn.disabled = true;
    const originalText = btn.innerText;
    const action = btn.id.replace('btn_', '');

    btn1 = document.getElementById('btn_update_app');
    btn1.disabled = true;
    btn2 = document.getElementById('btn_update_wcp');
    btn2.disabled = true;
    btn3 = document.getElementById('btn_update_firmware');
    btn3.disabled = true;

    btn.innerText = 'Подтверждение...';
    if (!confirm(`Файл: ${file.name}\nРазмер: ${(file.size / 1024 / 1024).toFixed(2)} МБ\n\nПродолжать?`)) {
        input.value = '';
        btn.disabled = false;
        btn.innerText = originalText;
        btn1.disabled = false;
        btn2.disabled = false;
        btn3.disabled = false;
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
      try {
        btn.innerText = 'Расчет SHA-256...';
        const arrayBuffer = e.target.result;
        const calculatedHash = sha256(arrayBuffer);
        console.info('calculatedHash: ', calculatedHash);

        btn.innerText = 'Загрузка...';
        btn.classList.add('btn-uploading');

        const formData = new FormData();
        formData.append('firmware', file);

        const api_url = "?action=" + action.trim() + `&fn=${file.name}&expected_hash=${calculatedHash}`;
        fetch(api_url, {
            method: 'POST',
            body: formData
        })
        .then(response => {
            if (!response.ok) {
                throw new Error(`Ошибка: ${response.status}`);
            }
            return response.text();
        })
        .then(result => {
            const ok = settings_updated(result);
            if(!ok) return;

            console.log("Status: ", result);
            const arr = result.split(/\s+/);
            const code = arr[0];

            note="\n\nsee /var/log/" + action.trim() + ".log"
            if (code === "SUCCESS") {
                message("Обновлено успешно", "success", 30000);
            } else if (code === "ERR_APP_NOT_STOP") {
                message("Необходимо остановить систему", "info");

            /* POST data parsing error messages */
            } else if (code === "ERR_HASH_MISMATCH") {
                message("Ошибка контрольной суммы" + note, 'error');
            } else if (code === "ERR_BAD_EXPECTED_HASH") {
                message("Не верный формат контрольной суммы" + note, 'error');
            } else if (code === "ERR_EMPTY_CONTENT") {
                message("Передан пустой блок данных" + note, 'error');
            } else if (code === "ERR_CONTENT_TOO_MUCH_SIZE") {
                message("Слишком большой размер обновления" + note, 'error');
            } else if (code === "ERR_UPDATE_CONTENT_WRONG") {
                message("Неверное содержимое обновления" + note, 'error');
            } else if (code === "ERR_PARSE_MULTIPART") {
                message("Передан некорректный блок данных" + note, 'error');

            /* unpacking update messages */
            } else if (code === "ERR_FILE_NOT_SAVED") {
                message("Ошибка сохранения принятых данных" + note, 'error');
            } else if (code === "ERR_ARCH_FORMAT_WRONG") {
                message("Неподдерживаемый тип сжатия" + note, 'error');
            } else if (code === "ERR_ARCH_EXT_WRONG") {
                message("Неверное расширение файла" + note, 'error');
            } else if (code === "ERR_UNPACK_FAILED") {
                message("Ошибка при распаковке обновления" + note, 'error');
            } else if (code === "ERR_UPDATE_FAILED") {
                message("Ошибка в процедуре обновления" + note, 'error');

            } else if (code === "ERR_BACKUP_FAILED") {
                message("Ошибка создания резервной копии текущей прошивки" + note, 'error');

            /* firmware update messages */
            } else if (code === "ERR_MOUNT_FAILED") {
                message("Ошибка монтирования раздела загрузки" + note, 'error');
            } else if (code === "ERR_UMOUNT_FAILED") {
                message("Ошибка демонтирования раздела загрузки" + note, 'error');
            } else if (code === "SUCCESS_FIRMWARE") {
                message("Обновлено успешно\n\nТребуется перезапуск устройства", "success", 30000);

            } else {
                message("Ошибка при обновлении\n\n[" + result.trim() + "]", 'error', 30000);
            }
        })
        .catch(err => {
            message_no_answer(err);
        })
        .finally(() => {
            btn.disabled = false;
            btn.innerText = originalText;
            btn.classList.remove('btn-uploading');
            input.value = '';
            btn1.disabled = false;
            btn2.disabled = false;
            btn3.disabled = false;
        });

    } catch (err) {
        msg = "Ошибка при обработке";
        console.error(msg + ":", err);
        message(msg + "\n\n" + err.message, 'error');
        btn.disabled = false;
        btn.innerText = originalText;
        input.value = '';
        btn1.disabled = false;
        btn2.disabled = false;
        btn3.disabled = false;
    }
  };

  reader.onerror = function() {
      msg = "Не удалось прочитать файл";
      console.error(msg);
      message(msg + "\n[" + err.message + "]", 'error', 15000);
      btn.disabled = false;
      btn.innerText = originalText;
      input.value = '';
      btn1.disabled = false;
      btn2.disabled = false;
      btn3.disabled = false;
  };

  console.info("file: ", file.name, "\nsize: ", file.size);
  reader.readAsArrayBuffer(file);
}

function message_close()
{
    container = document.getElementById('message-container-center');
    if (container) {
        container.innerHTML = '';
    }
    container = document.getElementById('message-container-right-top');
    if (container) {
        container.innerHTML = '';
    }
}

function message_action(text, type = 'info', timeout = 5000, style = '')
{
    message(text, type, 10000, style, 'center');
}

function message(text, type = 'info', timeout = 5000, style = '', position = 'right-top')
{
    let container;
    if (position === 'center') {
        container = document.getElementById('message-container-center');
    } else {
        container = document.getElementById('message-container-right-top');
    }
    if (!container) return;

    container.innerHTML = '';

    const oldTimerId = container.getAttribute('data-message-timer');
    if (oldTimerId) {
        clearTimeout(parseInt(oldTimerId, 10));
    }

    const el = document.createElement('div');
    el.className = `custom-message ${type}`;

    let htmlText = text.replace(/\r?\n/g, '<br>');
    el.innerHTML = `
        <span class="custom-message-text">${htmlText}</span>
        <span class="custom-message-close" onclick="this.parentElement.remove();">&times;</span>`;

    if (style !== '') {
       el.style.cssText += "; " + style;
    }

    container.appendChild(el);

    setTimeout(() => {
        if (el.parentNode) el.classList.add('show');
    }, 10);

    const newTimerId = setTimeout(() => {
        if (el.parentNode) {
            el.classList.remove('show');
            el.addEventListener('transitionend', () => {
                el.remove();
            });
        }
    }, timeout);

    container.setAttribute('data-message-timer', newTimerId);
}

function loadBBIMode()
{
    fetch('?api_get_bbi_mode')
        .then(response => response.text())
        .then(data => {
            message_close();
            const el = document.getElementById('id_bbimode');
            const name = data.trim();
            switch (name) {
                case 'ATLAS':
                case 'SARA2':
                case 'SIU':
                    el.value = name;
                    break;
                default:
                    el.value = '---';
                    message('Ошибка определения типа системы\n\n' + mode_name, 'error');
                    break;
            }
        })
        .catch(err => {
            message_no_answer(err);
        })
}

function setBBIMode(event)
{
    event.preventDefault();

    const formId = 'configFormBBIMode';
    const form = document.getElementById(formId);
    if (!form) return;

    const submitBtn = form.querySelector('button[type="submit"]');
    let originalBtnHtml = "";
    if (submitBtn) {
        const currentWidth = submitBtn.getBoundingClientRect().width;
        submitBtn.style.width = currentWidth + 'px';
        originalBtnHtml = submitBtn.innerHTML;
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner"></span>Сохранение...';
        submitBtn.style.opacity = "0.74";
    }

    const formData = new URLSearchParams(new FormData(document.getElementById(formId)));

    fetch('?api_set_bbi_mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString()
    })
    .then(response => response.text())
    .then(result => {
        const ok = check_500_status(result)
        if (ok) {
            window.location.reload(true);
        }
    })
    .catch(err => {
        message_no_answer(err);
    })
    .finally(() => {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnHtml ? originalBtnHtml : "Сохранить изменения";
        submitBtn.style.opacity = "1";
        submitBtn.style.width = '';
      }
    });
}

//document.addEventListener("DOMContentLoaded", () => {
//    updateBrowserClock();
//    setInterval(updateBrowserClock, 1000);
//});

window.onload = function()
{
    //document.getElementById('title').innerText = DEV_NAME + ' ' + MODE_NAME;
    const ip = window.location.hostname;
    const adr = ip.split('.').pop();
    const title = `[${adr}] ` + DEV_NAME + ' ' + MODE_NAME;
    document.title = title;

    document.getElementById('dev_name').innerHTML = DEV_NAME;
    document.getElementById('mode_name').innerText = '[' + MODE_NAME + ']';
    document.getElementById('title_wcp_ver').innerText = WCPVER_TITLE;

    document.getElementById('menu_atlascfg').style.display = 'none';
    document.getElementById('menu_sara2cfg').style.display = 'none';
    document.getElementById('menu_siucfg'  ).style.display = 'none';
    document.getElementById('menu_witscfg' ).style.display = 'none';

    if (MODE === 'ATLAS') {
        document.getElementById('menu_atlascfg').style.display = 'block';
        document.getElementById('menu_witscfg').style.display  = 'block';
    } else if (MODE === 'SARA2') {
        document.getElementById('menu_sara2cfg').style.display = 'block';
    } else if (MODE === 'SIU') {
        document.getElementById('menu_siucfg').style.display = 'block';
    }

    updateBrowserClock();
    setInterval(updateBrowserClock, 1000);
    switchView('status');
};
