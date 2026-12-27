/*
 * Copyright 2016 Google Inc. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
'use strict';

(function() {
  var Marzipano = window.Marzipano;
  var bowser = window.bowser;
  var screenfull = window.screenfull;
  var data = window.APP_DATA;

  // Grab elements from DOM.
  var panoElement = document.querySelector('#pano');
  var sceneNameElement = document.querySelector('#titleBar .sceneName');
  var sceneListElement = document.querySelector('#sceneList');
  var sceneElements = document.querySelectorAll('#sceneList .scene');
  var sceneListToggleElement = document.querySelector('#sceneListToggle');
  var autorotateToggleElement = document.querySelector('#autorotateToggle');
  var fullscreenToggleElement = document.querySelector('#fullscreenToggle');

  // Detect desktop or mobile mode.
  if (window.matchMedia) {
    var setMode = function() {
      if (mql.matches) {
        document.body.classList.remove('desktop');
        document.body.classList.add('mobile');
      } else {
        document.body.classList.remove('mobile');
        document.body.classList.add('desktop');
      }
    };
    var mql = matchMedia("(max-width: 500px), (max-height: 500px)");
    setMode();
    mql.addListener(setMode);
  } else {
    document.body.classList.add('desktop');
  }

  // Detect whether we are on a touch device.
  document.body.classList.add('no-touch');
  window.addEventListener('touchstart', function() {
    document.body.classList.remove('no-touch');
    document.body.classList.add('touch');
  });

  // Use tooltip fallback mode on IE < 11.
  if (bowser.msie && parseFloat(bowser.version) < 11) {
    document.body.classList.add('tooltip-fallback');
  }

  // Viewer options.
  var viewerOpts = {
    controls: {
      mouseViewMode: data.settings.mouseViewMode
    }
  };

  // Initialize viewer.
  var viewer = new Marzipano.Viewer(panoElement, viewerOpts);
  window.marzipanoViewer = viewer;

  // Create scenes.
  var scenes = data.scenes.map(function(data) {
    var urlPrefix = "tiles";
    var source = Marzipano.ImageUrlSource.fromString(
      urlPrefix + "/" + data.id + "/{z}/{f}/{y}/{x}.jpg",
      { cubeMapPreviewUrl: urlPrefix + "/" + data.id + "/preview.jpg" });
    var geometry = new Marzipano.CubeGeometry(data.levels);

    var limiter = Marzipano.RectilinearView.limit.traditional(data.faceSize, 100*Math.PI/180, 120*Math.PI/180);
    var view = new Marzipano.RectilinearView(data.initialViewParameters, limiter);

    var scene = viewer.createScene({
      source: source,
      geometry: geometry,
      view: view,
      pinFirstLevel: true
    });

    // Create link hotspots.
    data.linkHotspots.forEach(function(hotspot) {
      var element = createLinkHotspotElement(hotspot);
      scene.hotspotContainer().createHotspot(element, { yaw: hotspot.yaw, pitch: hotspot.pitch });
    });

    // Create info hotspots.
    data.infoHotspots.forEach(function(hotspot) {
      var element = createInfoHotspotElement(hotspot);
      scene.hotspotContainer().createHotspot(element, { yaw: hotspot.yaw, pitch: hotspot.pitch });
    });

    return {
      data: data,
      scene: scene,
      view: view
    };
  });

  window.__marzipanoScenes = scenes;
  window.switchToMarzipanoScene = function(index) {
    if (!scenes[index]) return;
    switchScene(scenes[index]);
    window.dispatchEvent(new CustomEvent('marzipano-scene-changed', {
      detail: { sceneId: scenes[index].data.id }
    }));
  };

  // Set up autorotate, if enabled.
  var autorotate = Marzipano.autorotate({
    yawSpeed: 0.03,
    targetPitch: 0,
    targetFov: Math.PI/2
  });
  if (data.settings.autorotateEnabled) {
    autorotateToggleElement.classList.add('enabled');
  }

  // Set handler for autorotate toggle.
  autorotateToggleElement.addEventListener('click', toggleAutorotate);

  // Set up fullscreen mode, if supported.
  if (screenfull.enabled && data.settings.fullscreenButton) {
    document.body.classList.add('fullscreen-enabled');
    fullscreenToggleElement.addEventListener('click', function() {
      screenfull.toggle();
    });
    screenfull.on('change', function() {
      if (screenfull.isFullscreen) {
        fullscreenToggleElement.classList.add('enabled');
      } else {
        fullscreenToggleElement.classList.remove('enabled');
      }
    });
  } else {
    document.body.classList.add('fullscreen-disabled');
  }

  // Set handler for scene list toggle.
  sceneListToggleElement.addEventListener('click', toggleSceneList);

  // Start with the scene list open on desktop.
  if (!document.body.classList.contains('mobile')) {
    showSceneList();
  }

  // Set handler for scene switch.
  scenes.forEach(function(scene) {
    var el = document.querySelector('#sceneList .scene[data-id="' + scene.data.id + '"]');
    el.addEventListener('click', function() {
      switchScene(scene);
      // On mobile, hide scene list after selecting a scene.
      if (document.body.classList.contains('mobile')) {
        hideSceneList();
      }
    });
  });

  // DOM elements for view controls.
  var viewUpElement = document.querySelector('#viewUp');
  var viewDownElement = document.querySelector('#viewDown');
  var viewLeftElement = document.querySelector('#viewLeft');
  var viewRightElement = document.querySelector('#viewRight');
  var viewInElement = document.querySelector('#viewIn');
  var viewOutElement = document.querySelector('#viewOut');

  // Dynamic parameters for controls.
  var velocity = 0.7;
  var friction = 3;

  // Associate view controls with elements.
  var controls = viewer.controls();
  controls.registerMethod('upElement',    new Marzipano.ElementPressControlMethod(viewUpElement,     'y', -velocity, friction), true);
  controls.registerMethod('downElement',  new Marzipano.ElementPressControlMethod(viewDownElement,   'y',  velocity, friction), true);
  controls.registerMethod('leftElement',  new Marzipano.ElementPressControlMethod(viewLeftElement,   'x', -velocity, friction), true);
  controls.registerMethod('rightElement', new Marzipano.ElementPressControlMethod(viewRightElement,  'x',  velocity, friction), true);
  controls.registerMethod('inElement',    new Marzipano.ElementPressControlMethod(viewInElement,  'zoom', -velocity, friction), true);
  controls.registerMethod('outElement',   new Marzipano.ElementPressControlMethod(viewOutElement, 'zoom',  velocity, friction), true);

  function sanitize(s) {
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;');
  }

  function switchScene(scene) {
    stopAutorotate();
    scene.view.setParameters(scene.data.initialViewParameters);
    scene.scene.switchTo();
    startAutorotate();
    updateSceneName(scene);
    updateSceneList(scene);
    window.__activeMarzipanoView = scene.view;
  }

  function updateSceneName(scene) {
    sceneNameElement.innerHTML = sanitize(scene.data.name);
  }

  function updateSceneList(scene) {
    for (var i = 0; i < sceneElements.length; i++) {
      var el = sceneElements[i];
      if (el.getAttribute('data-id') === scene.data.id) {
        el.classList.add('current');
      } else {
        el.classList.remove('current');
      }
    }
  }

  function showSceneList() {
    sceneListElement.classList.add('enabled');
    sceneListToggleElement.classList.add('enabled');
  }

  function hideSceneList() {
    sceneListElement.classList.remove('enabled');
    sceneListToggleElement.classList.remove('enabled');
  }

  function toggleSceneList() {
    sceneListElement.classList.toggle('enabled');
    sceneListToggleElement.classList.toggle('enabled');
  }

  function startAutorotate() {
    if (!autorotateToggleElement.classList.contains('enabled')) {
      return;
    }
    viewer.startMovement(autorotate);
    viewer.setIdleMovement(3000, autorotate);
  }

  function stopAutorotate() {
    viewer.stopMovement();
    viewer.setIdleMovement(Infinity);
  }

  function toggleAutorotate() {
    if (autorotateToggleElement.classList.contains('enabled')) {
      autorotateToggleElement.classList.remove('enabled');
      stopAutorotate();
    } else {
      autorotateToggleElement.classList.add('enabled');
      startAutorotate();
    }
  }

  function createLinkHotspotElement(hotspot) {

    // Create wrapper element to hold icon and tooltip.
    var wrapper = document.createElement('div');
    wrapper.classList.add('hotspot');
    wrapper.classList.add('link-hotspot');

    // Create image element.
    var icon = document.createElement('img');
    icon.src = 'img/link.png';
    icon.classList.add('link-hotspot-icon');

    // Set rotation transform.
    var transformProperties = [ '-ms-transform', '-webkit-transform', 'transform' ];
    for (var i = 0; i < transformProperties.length; i++) {
      var property = transformProperties[i];
      icon.style[property] = 'rotate(' + hotspot.rotation + 'rad)';
    }

    // Add click event handler.
    wrapper.addEventListener('click', function() {
      switchScene(findSceneById(hotspot.target));
    });

    // Prevent touch and scroll events from reaching the parent element.
    // This prevents the view control logic from interfering with the hotspot.
    stopTouchAndScrollEventPropagation(wrapper);

    // Create tooltip element.
    var tooltip = document.createElement('div');
    tooltip.classList.add('hotspot-tooltip');
    tooltip.classList.add('link-hotspot-tooltip');
    tooltip.innerHTML = findSceneDataById(hotspot.target).name;

    wrapper.appendChild(icon);
    wrapper.appendChild(tooltip);

    return wrapper;
  }

  function createInfoHotspotElement(hotspot) {

    // Create wrapper element to hold icon and tooltip.
    var wrapper = document.createElement('div');
    wrapper.classList.add('hotspot');
    wrapper.classList.add('info-hotspot');

    // Create hotspot/tooltip header.
    var header = document.createElement('div');
    header.classList.add('info-hotspot-header');

    // Create image element.
    var iconWrapper = document.createElement('div');
    iconWrapper.classList.add('info-hotspot-icon-wrapper');
    var icon = document.createElement('img');
    icon.src = 'img/info.png';
    icon.classList.add('info-hotspot-icon');
    iconWrapper.appendChild(icon);

    // Create title element.
    var titleWrapper = document.createElement('div');
    titleWrapper.classList.add('info-hotspot-title-wrapper');
    var title = document.createElement('div');
    title.classList.add('info-hotspot-title');
    title.innerHTML = hotspot.title;
    titleWrapper.appendChild(title);

    // Create close element.
    var closeWrapper = document.createElement('div');
    closeWrapper.classList.add('info-hotspot-close-wrapper');
    var closeIcon = document.createElement('img');
    closeIcon.src = 'img/close.png';
    closeIcon.classList.add('info-hotspot-close-icon');
    closeWrapper.appendChild(closeIcon);

    // Construct header element.
    header.appendChild(iconWrapper);
    header.appendChild(titleWrapper);
    header.appendChild(closeWrapper);

    // Create text element.
    var text = document.createElement('div');
    text.classList.add('info-hotspot-text');
    text.innerHTML = hotspot.text;

    // Place header and text into wrapper element.
    wrapper.appendChild(header);
    wrapper.appendChild(text);

    // Create a modal for the hotspot content to appear on mobile mode.
    var modal = document.createElement('div');
    modal.innerHTML = wrapper.innerHTML;
    modal.classList.add('info-hotspot-modal');
    document.body.appendChild(modal);

    var toggle = function() {
      wrapper.classList.toggle('visible');
      modal.classList.toggle('visible');
    };

    // Show content when hotspot is clicked.
    wrapper.querySelector('.info-hotspot-header').addEventListener('click', toggle);

    // Hide content when close icon is clicked.
    modal.querySelector('.info-hotspot-close-wrapper').addEventListener('click', toggle);

    // Prevent touch and scroll events from reaching the parent element.
    // This prevents the view control logic from interfering with the hotspot.
    stopTouchAndScrollEventPropagation(wrapper);

    return wrapper;
  }

  // Prevent touch and scroll events from reaching the parent element.
  function stopTouchAndScrollEventPropagation(element, eventList) {
    var eventList = [ 'touchstart', 'touchmove', 'touchend', 'touchcancel',
                      'wheel', 'mousewheel' ];
    for (var i = 0; i < eventList.length; i++) {
      element.addEventListener(eventList[i], function(event) {
        event.stopPropagation();
      });
    }
  }

  function findSceneById(id) {
    for (var i = 0; i < scenes.length; i++) {
      if (scenes[i].data.id === id) {
        return scenes[i];
      }
    }
    return null;
  }

  function findSceneDataById(id) {
    for (var i = 0; i < data.scenes.length; i++) {
      if (data.scenes[i].id === id) {
        return data.scenes[i];
      }
    }
    return null;
  }

  // Display the initial scene.
  switchScene(scenes[0]);
  function refreshViewerSize() {
    try {
      if (window.marzipanoViewer && typeof window.marzipanoViewer.updateSize === 'function') {
        window.marzipanoViewer.updateSize();
      }
      if (window.pannellum && typeof window.pannellum.getViewer === 'function') {
        var pannellumViewer = window.pannellum.getViewer();
        if (pannellumViewer && typeof pannellumViewer.resize === 'function') {
          pannellumViewer.resize();
        }
      }
    } catch (error) {}
  }
  if (window.ResizeObserver && panoElement) {
    var panoResizeObserver = new ResizeObserver(function(entries) {
      var rect = entries[0].contentRect;
      if (rect.width > 0 && rect.height > 0) {
        refreshViewerSize();
      }
    });
    panoResizeObserver.observe(panoElement);
  }

})();

(function () {
  'use strict';

  function showCustomDialog(message, confirmOnly) {
    var dialog = document.querySelector('#customDialog');
    var messageNode = document.querySelector('#customDialogMessage');
    var cancelButton = document.querySelector('#customDialogCancel');
    var confirmButton = document.querySelector('#customDialogConfirm');
    messageNode.textContent = message;
    cancelButton.style.display = confirmOnly ? 'none' : 'inline-block';
    dialog.classList.add('open');
    dialog.setAttribute('aria-hidden', 'false');
    return new Promise(function(resolve) {
      function close(result) {
        dialog.classList.remove('open');
        dialog.setAttribute('aria-hidden', 'true');
        cancelButton.onclick = null;
        confirmButton.onclick = null;
        resolve(result);
      }
      cancelButton.onclick = function() { close(false); };
      confirmButton.onclick = function() { close(true); };
    });
  }

  function showCustomAlert(message) {
    return showCustomDialog(message, true);
  }

  function showCustomConfirm(message) {
    return showCustomDialog(message, false);
  }

  var overlay = document.querySelector('#cameraOverlay');
  var cameraStage = document.querySelector('#cameraStage');
  var panoSurface = document.querySelector('#pano');
  var openButton = document.querySelector('#openCameraButton');
  var closeButton = document.querySelector('#closeCameraButton');
  var foregroundCanvas = document.querySelector('#foregroundCanvas');
  var mascotCanvas = document.querySelector('#mascotCanvas');
  var personImage = document.querySelector('#personImage');
  var objectRotateHandle = document.querySelector('#objectRotateHandle');
  var personUpload = document.querySelector('#personUpload');
  var removalStatus = document.querySelector('#removalStatus');
  var shutterButton = document.querySelector('#shutterButton');
  var compositeCanvas = document.querySelector('#compositeCanvas');
  var photoGrid = document.querySelector('#photoGrid');
  var modeFull = document.querySelector('#modeFull');
  var modeHalf = document.querySelector('#modeHalf');
  var personLayers = [];
  var selectedPerson = null;
  var personState = { x: 0, y: 0, scale: .25, rotation: 0 };
  var personSizeInput = document.querySelector('#personSize');
  var personSizeValue = document.querySelector('#personSizeValue');
  var personRotationInput = document.querySelector('#personRotation');
  var personRotationValue = document.querySelector('#personRotationValue');
  var personCopyButton = document.querySelector('#personCopy');
  var personRemoveButton = document.querySelector('#personRemove');
  var mascotRotationYInput = document.querySelector('#mascotRotationY');
  var mascotRotationZInput = document.querySelector('#mascotRotationZ');
  var mascotRotationYValue = document.querySelector('#mascotRotationYValue');
  var mascotRotationZValue = document.querySelector('#mascotRotationZValue');
  var mascotSizeInput = document.querySelector('#mascotSize');
  var mascotSizeValue = document.querySelector('#mascotSizeValue');
  var mascotScale = .25;
  var mascotState = { x: 0, y: 0 };
  var currentSceneId = '0-_';
  window.addEventListener('marzipano-scene-changed', function(event) {
    currentSceneId = event.detail.sceneId;
  });
  var threeApi = null;
  var mascotModel = null;
  var mascotRenderer = null;
  var mascotScene = null;
  var mascotCamera = null;
  var mascotVisibleNow = false;
  var mascotRenderLoopActive = false;
  var mascotInstances = [];
  var mascotModelCache = Object.create(null);
  var mascotClearVersion = 0;
  var selectedMascot = null;
  var selectedCameraObject = null;
  var rotationDragState = null;
  var mascotPanMouseControlId = 'mascotCanvasMousePan';
  var mascotPanTouchControlId = 'mascotCanvasTouchPan';
  var cameraControls = window.marzipanoViewer.controls();
  cameraControls.registerMethod(
    mascotPanMouseControlId,
    new window.Marzipano.DragControlMethod(mascotCanvas, 'mouse'),
    false
  );
  cameraControls.registerMethod(
    mascotPanTouchControlId,
    new window.Marzipano.DragControlMethod(mascotCanvas, 'touch'),
    false
  );

  function setMascotCanvasPanning(enabled) {
    var methodIds = [mascotPanMouseControlId, mascotPanTouchControlId];
    methodIds.forEach(function(id) {
      if (enabled) {
        cameraControls.enableMethod(id);
      } else {
        cameraControls.disableMethod(id);
      }
    });
  }

  function updateSizeValue(input, output) {
    output.textContent = Number(input.value).toFixed(2) + '×';
  }

  function syncPersonControls() {
    var hasSelectedPerson = !!selectedPerson &&
      personLayers.indexOf(selectedPerson) !== -1;
    personSizeInput.disabled = !hasSelectedPerson;
    personRotationInput.disabled = !hasSelectedPerson;
    personCopyButton.disabled = !hasSelectedPerson;
    personRemoveButton.disabled = personLayers.length === 0;
    personRemoveButton.textContent = hasSelectedPerson
      ? '🗑️ 移除選取'
      : '🗑️ 清空人物';
    if (hasSelectedPerson) {
      personSizeInput.value = String(selectedPerson.scale);
      personRotationInput.value = String(Math.round(selectedPerson.rotation));
      personRotationValue.textContent =
        Math.round(selectedPerson.rotation) + '°';
      updateSizeValue(personSizeInput, personSizeValue);
    }
  }

  updateSizeValue(personSizeInput, personSizeValue);
  updateSizeValue(mascotSizeInput, mascotSizeValue);
  personSizeInput.addEventListener('input', function () {
    if (!selectedPerson) return;
    personState.scale = Number(personSizeInput.value);
    updateSizeValue(personSizeInput, personSizeValue);
    applyPersonTransform(selectedPerson);
  });
  mascotSizeInput.addEventListener('input', function () {
    if (!selectedMascot) return;
    mascotScale = Number(mascotSizeInput.value);
    updateSizeValue(mascotSizeInput, mascotSizeValue);
    selectedMascot.scale = mascotScale;
    updateMascotObject(selectedMascot);
  });
  personRotationInput.addEventListener('input', function() {
    setPersonRotation(Number(personRotationInput.value));
  });
  mascotRotationYInput.addEventListener('input', function() {
    setMascotRotation('y', Number(mascotRotationYInput.value));
  });
  mascotRotationZInput.addEventListener('input', function() {
    setMascotRotation('z', Number(mascotRotationZInput.value));
  });
  document.querySelector('#resetObjectRotation').addEventListener('click', function() {
    if (!selectedCameraObject) return;
    if (selectedCameraObject.type === 'person') {
      setPersonRotation(0);
    } else {
      setMascotRotation('y', 0);
      setMascotRotation('z', 0);
    }
  });
  objectRotateHandle.addEventListener('pointerdown', beginObjectRotation);
  window.addEventListener('pointermove', updateObjectRotation);
  window.addEventListener('pointerup', endObjectRotation);
  window.addEventListener('pointercancel', endObjectRotation);

  var apiKeyInput = document.querySelector('#apiKeyInput');
  var apiKeyStatus = document.querySelector('#apiKeyStatus');
  var apiModePanel = document.querySelector('#apiModePanel');
  var apiPanelToggle = document.querySelector('#apiPanelToggle');
  var toggleApiKeyVisibility = document.querySelector('#toggleApiKeyVisibility');
  var savedKey = '';
  var activeApiKey = '';
  var apiStorageError = null;

  function isValidApiKey(key) {
    var normalizedKey = String(key || '').trim();
    return normalizedKey.length > 15 &&
      !/\s/.test(normalizedKey) &&
      /^(?:AIza|AQ\.|sk-)/.test(normalizedKey);
  }

  function setApiKeyStatus(message, state) {
    apiKeyStatus.textContent = message;
    apiKeyStatus.dataset.state = state || '';
  }

  function updateApiKeyStatus() {
    if (apiStorageError) {
      setApiKeyStatus('⚠️ 無法讀取或更新本機 API Key 設定。', 'error');
    } else if (apiKeyInput.value.trim() !== savedKey) {
      setApiKeyStatus('🟡 有尚未儲存的變更。', 'dirty');
    } else if (savedKey && isValidApiKey(savedKey)) {
      setApiKeyStatus('🟢 已就緒（Gemini / Vertex AI / OpenAI）', 'ready');
    } else {
      setApiKeyStatus('⚪ 尚未設定 API Key', 'empty');
    }
  }

  function loadSavedApiKey() {
    var removedInvalidKey = false;
    try {
      var storedKey = window.localStorage.getItem('app_api_key') || '';
      storedKey = storedKey.trim();
      if (storedKey && !isValidApiKey(storedKey)) {
        window.localStorage.removeItem('app_api_key');
        storedKey = '';
        removedInvalidKey = true;
      }
      savedKey = storedKey;
      apiStorageError = null;
    } catch (error) {
      apiStorageError = error;
      console.error('API Key 本機設定讀取或清理失敗:', error);
    }
    activeApiKey = savedKey;
    apiKeyInput.value = savedKey;
    apiKeyInput.type = 'password';
    toggleApiKeyVisibility.setAttribute('aria-pressed', 'false');
    toggleApiKeyVisibility.setAttribute('aria-label', '顯示 API Key');
    toggleApiKeyVisibility.textContent = '👁️';
    if (removedInvalidKey && !apiStorageError) {
      setApiKeyStatus('⚪ 已移除無效的舊 API Key，尚未設定新 Key。', 'empty');
    } else {
      updateApiKeyStatus();
    }
  }

  function saveApiKey(key) {
    key = String(key || '').trim();
    try {
      window.localStorage.setItem('app_api_key', key);
    } catch (error) {
      apiStorageError = error;
      console.error('API Key 本機設定儲存失敗:', error);
      throw new Error('無法儲存 API Key，請檢查瀏覽器的本機儲存權限。');
    }
    if (key !== activeApiKey) {
      clearGeminiModelCache();
      bensonChatHistory = [];
    }
    savedKey = key;
    activeApiKey = key;
    apiStorageError = null;
    apiKeyInput.value = key;
    updateAILock();
    updateApiKeyStatus();
  }

  loadSavedApiKey();

  apiKeyInput.addEventListener('input', updateApiKeyStatus);
  toggleApiKeyVisibility.addEventListener('click', function() {
    var showKey = apiKeyInput.type === 'password';
    apiKeyInput.type = showKey ? 'text' : 'password';
    toggleApiKeyVisibility.setAttribute('aria-pressed', showKey ? 'true' : 'false');
    toggleApiKeyVisibility.setAttribute(
      'aria-label',
      showKey ? '隱藏 API Key' : '顯示 API Key'
    );
    toggleApiKeyVisibility.textContent = showKey ? '🙈' : '👁️';
  });

  document.querySelector('#saveApiSettings').addEventListener('click', async function() {
    var key = apiKeyInput.value.trim();
    if (!isValidApiKey(key)) {
      setApiKeyStatus('⚠️ 請確認 Key 長度超過 15 碼、無空白，且為 AIza、AQ. 或 sk- 格式。', 'error');
      await showCustomAlert('請輸入超過 15 碼、不含空白，且以 AIza、AQ. 或 sk- 開頭的 API Key。');
      return;
    }
    try {
      saveApiKey(key);
      setApiKeyStatus('🟢 已就緒（Gemini / Vertex AI / OpenAI）', 'ready');
    } catch (error) {
      setApiKeyStatus('⚠️ API Key 儲存失敗。', 'error');
      await showCustomAlert(error.message);
    }
  });

  document.querySelector('#clearApiKey').addEventListener('click', async function() {
    try {
      window.localStorage.removeItem('app_api_key');
    } catch (error) {
      apiStorageError = error;
      console.error('API Key 本機設定清除失敗:', error);
      setApiKeyStatus('⚠️ 無法清除本機 API Key。', 'error');
      await showCustomAlert('無法清除 API Key，請檢查瀏覽器的本機儲存權限。');
      return;
    }
    savedKey = '';
    activeApiKey = '';
    clearGeminiModelCache();
    bensonChatHistory = [];
    apiStorageError = null;
    apiKeyInput.value = '';
    apiKeyInput.type = 'password';
    toggleApiKeyVisibility.setAttribute('aria-pressed', 'false');
    toggleApiKeyVisibility.setAttribute('aria-label', '顯示 API Key');
    toggleApiKeyVisibility.textContent = '👁️';
    updateAILock();
    setApiKeyStatus('🗑️ 已清除 API Key', 'cleared');
  });

  var welcomePage = document.querySelector('#welcomePage');
  var sceneSelectPage = document.querySelector('#sceneSelectPage');
  var experiencePage = document.querySelector('#experiencePage');
  var quickSceneBar = document.querySelector('#quickSceneBar');
  var quickSceneButtons = document.querySelector('#quickSceneButtons');
  var randomAgain = document.querySelector('#randomAgain');
  var settingsGear = document.querySelector('#settingsGear');

  function showGamePage(page) {
    welcomePage.classList.toggle('active', page === 'welcome');
    sceneSelectPage.classList.toggle('active', page === 'scenes');
    experiencePage.classList.toggle('active', page === 'experience');
    settingsGear.style.display = page === 'experience' ? 'none' : 'block';
    document.querySelector('#guideButton').style.display =
      page === 'experience' ? 'none' : 'block';
    if (page === 'experience') {
      quickSceneBar.style.display = 'flex';
    } else {
      quickSceneBar.style.display = 'none';
    }
  }

  document.querySelector('#startAdventure').addEventListener('click', function () {
    showGamePage('scenes');
  });
  document.querySelector('#sceneBackHome').addEventListener('click', function () {
    showGamePage('welcome');
  });
  document.querySelector('#backToScenes').addEventListener('click', function () {
    showGamePage('scenes');
  });

  function openApiSettingsPanel() {
    loadSavedApiKey();
    apiModePanel.classList.remove('collapsed');
    apiPanelToggle.textContent = '‹';
    apiPanelToggle.setAttribute('aria-label', '收合 API 設定');
    apiModePanel.classList.add('open');
    apiModePanel.setAttribute('aria-hidden', 'false');
    settingsGear.setAttribute('aria-expanded', 'true');
  }

  function closeApiSettingsPanel() {
    loadSavedApiKey();
    apiModePanel.classList.remove('open', 'collapsed');
    apiModePanel.setAttribute('aria-hidden', 'true');
    apiPanelToggle.textContent = '‹';
    apiPanelToggle.setAttribute('aria-label', '收合 API 設定');
    settingsGear.setAttribute('aria-expanded', 'false');
  }

  settingsGear.addEventListener('click', function (event) {
    event.stopPropagation();
    if (apiModePanel.classList.contains('open')) {
      closeApiSettingsPanel();
    } else {
      openApiSettingsPanel();
    }
  });
  document.querySelector('#closeApiSettings').addEventListener(
    'click',
    closeApiSettingsPanel
  );
  document.querySelector('#cancelApiSettings').addEventListener(
    'click',
    closeApiSettingsPanel
  );
  document.addEventListener('click', function (event) {
    if (event.target && typeof event.target.closest === 'function' &&
        event.target.closest('#aiOpenApiSettings')) {
      openApiSettingsPanel();
      return;
    }
    if (apiModePanel.classList.contains('open') &&
        !apiModePanel.contains(event.target) && event.target !== settingsGear) {
      closeApiSettingsPanel();
    }
  });
  document.addEventListener('keydown', function(event) {
    if (event.key === 'Escape' && apiModePanel.classList.contains('open')) {
      closeApiSettingsPanel();
    }
  });

  function enterScene(index) {
    showGamePage('experience');
    window.requestAnimationFrame(function () {
      if (window.marzipanoViewer && typeof window.marzipanoViewer.updateSize === 'function') {
        window.marzipanoViewer.updateSize();
      }
      if (typeof window.switchToMarzipanoScene === 'function') {
        window.switchToMarzipanoScene(index);
      }
    });
  }

  function buildQuickButtons(indices, randomMode) {
    quickSceneButtons.innerHTML = '';
    indices.forEach(function (index) {
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = String(index + 1);
      button.addEventListener('click', function () {
        enterScene(index);
      });
      quickSceneButtons.appendChild(button);
    });
    quickSceneBar.classList.toggle('random', randomMode);
  }

  function enterRandomScene() {
    var currentIndex = -1;
    if (window.__marzipanoScenes) {
      window.__marzipanoScenes.forEach(function(scene, index) {
        if (scene.data.id === currentSceneId) currentIndex = index;
      });
    }
    var choices = [5, 6, 7].filter(function(index) {
      return index !== currentIndex;
    });
    var index = choices[Math.floor(Math.random() * choices.length)];
    buildQuickButtons([], true);
    enterScene(index);
  }

  document.querySelectorAll('.sceneCard').forEach(function (card) {
    card.addEventListener('click', function () {
      var group = card.getAttribute('data-group');
      if (group === 'yuhe') {
        buildQuickButtons([0, 1, 2], false);
        enterScene(0);
      } else if (group === 'carbon') {
        buildQuickButtons([3, 4], false);
        enterScene(3);
      } else {
        enterRandomScene();
      }
    });
  });
  randomAgain.addEventListener('click', enterRandomScene);

  apiPanelToggle.addEventListener('click', function () {
    var collapsed = apiModePanel.classList.toggle('collapsed');
    apiPanelToggle.textContent = collapsed ? '›' : '‹';
    apiPanelToggle.setAttribute(
      'aria-label',
      collapsed ? '展開 API 設定' : '收合 API 設定'
    );
  });

  mascotCanvas.style.display = 'none';
  var propsDrawer = document.querySelector('#propsDrawer');
  var openPropsDrawer = document.querySelector('#openPropsDrawer');
  var closePropsDrawer = document.querySelector('#closePropsDrawer');
  var cameraLayoutMode = 'closed';

  function getPhotoAlbumLeftBoundary() {
    var album = document.querySelector('#photoAlbum');
    if (!album || getComputedStyle(album).display === 'none') return window.innerWidth;
    var rect = album.getBoundingClientRect();
    if (!rect.width || !rect.height) return window.innerWidth;
    if (album.classList.contains('collapsed')) {
      return window.innerWidth - 12 - rect.width;
    }
    return rect.left;
  }

  function getPropsDrawerLeft(width) {
    var maxLeft = Math.min(
      window.innerWidth - width - 8,
      getPhotoAlbumLeftBoundary() - width - 12
    );
    if (maxLeft < 8) return 8;
    return Math.max(8, Math.min((window.innerWidth - width) / 2, maxLeft));
  }

  openPropsDrawer.addEventListener('click', function () {
    propsDrawer.classList.toggle('open');
    propsDrawer.setAttribute('aria-hidden',
      propsDrawer.classList.contains('open') ? 'false' : 'true');
    positionCameraControls();
  });
  closePropsDrawer.addEventListener('click', function () {
    propsDrawer.classList.remove('open');
    propsDrawer.setAttribute('aria-hidden', 'true');
    positionCameraControls();
  });

  var propsDragHandle = document.querySelector('#propsDragHandle');
  var propsDragging = false;
  var propsOffsetX = 0;
  var propsOffsetY = 0;
  propsDragHandle.addEventListener('pointerdown', function(event) {
    event.preventDefault();
    propsDragging = true;
    propsOffsetX = event.clientX - propsDrawer.getBoundingClientRect().left;
    propsOffsetY = event.clientY - propsDrawer.getBoundingClientRect().top;
  });
  window.addEventListener('pointermove', function(event) {
    if (!propsDragging) return;
    var rect = propsDrawer.getBoundingClientRect();
    var minLeft = 8;
    var maxLeft = Math.min(
      window.innerWidth - rect.width - 8,
      getPhotoAlbumLeftBoundary() - rect.width - 12
    );
    var shutterRect = shutterButton.getBoundingClientRect();
    var minTop = 8;
    var maxTop = Math.min(window.innerHeight - rect.height - 8,
      shutterRect.top - rect.height - 12);
    if (cameraLayoutMode === 'side') {
      maxLeft = Math.min(maxLeft,
        document.querySelector('#cameraStage').getBoundingClientRect().left - rect.width - 12);
    }
    var top = Math.max(minTop, Math.min(maxTop, event.clientY - propsOffsetY));
    var left = Math.max(minLeft, Math.min(maxLeft, event.clientX - propsOffsetX));
    propsDrawer.style.left = left + 'px';
    propsDrawer.style.right = 'auto';
    propsDrawer.style.bottom = 'auto';
    propsDrawer.style.top = top + 'px';
  });
  window.addEventListener('pointerup', function() { propsDragging = false; });

  document.querySelectorAll('.mascotAdd').forEach(function(button) {
    button.addEventListener('click', function () {
      addMascot(button.getAttribute('data-model'));
    });
  });
  document.querySelector('#mascotCopy').addEventListener('click', copySelectedMascot);
  document.querySelector('#mascotClear').addEventListener('click', clearMascots);
  personCopyButton.addEventListener('click', copySelectedPerson);
  personRemoveButton.addEventListener('click', removeOrClearPeople);

  function resetCameraProps() {
    clearAllPeople();
    personSizeInput.value = '0.25';
    updateSizeValue(personSizeInput, personSizeValue);
    personRotationInput.value = '0';
    personRotationValue.textContent = '0°';
    mascotSizeInput.value = '0.25';
    updateSizeValue(mascotSizeInput, mascotSizeValue);
    mascotRotationYInput.value = '0';
    mascotRotationZInput.value = '0';
    mascotRotationYValue.textContent = '0°';
    mascotRotationZValue.textContent = '0°';
    mascotScale = .25;
    rotationDragState = null;
    selectedCameraObject = null;
    selectedPerson = null;
    personState = { x: 0, y: 0, scale: .25, rotation: 0 };
    objectRotateHandle.hidden = true;
    document.querySelector('#objectRotationControls').hidden = true;
    removalStatus.textContent = '';
    propsDrawer.classList.remove('open');
    propsDrawer.classList.remove('bottom-sheet');
    propsDrawer.setAttribute('aria-hidden', 'true');
    propsDrawer.style.left = '';
    propsDrawer.style.top = '';
    propsDrawer.style.right = '';
    propsDrawer.style.bottom = '';
    propsDrawer.style.width = '';
    propsDrawer.style.maxHeight = '';
    propsDrawer.style.transform = '';
    cameraLayoutMode = 'closed';
    setMascotCanvasPanning(false);
    clearMascots();
    mascotCanvas.removeEventListener('pointerdown', mascotPointerDown, true);
    window.removeEventListener('pointermove', mascotPointerMove);
    window.removeEventListener('pointerup', mascotPointerUp);
    window.removeEventListener('pointercancel', mascotPointerUp);
    personDraggingLayer = null;
    cameraStage.removeEventListener('pointerdown', personPointerDown, true);
    cameraStage.removeEventListener('wheel', personWheel, true);
    panoSurface.removeEventListener('pointerdown', cameraBackgroundPointerDown, true);
    window.removeEventListener('pointermove', personPointerMove);
    window.removeEventListener('pointerup', personPointerUp);
    window.removeEventListener('pointercancel', personPointerUp);
  }

  openButton.addEventListener('click', function () {
    resetCameraProps();
    document.body.classList.add('camera-open');
    openButton.style.display = 'none';
    quickSceneBar.style.display = 'none';
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    overlay.appendChild(document.querySelector('#cameraToolbar'));
    overlay.appendChild(shutterButton);
    mascotCanvas.addEventListener('pointerdown', mascotPointerDown, true);
    cameraStage.addEventListener('pointerdown', personPointerDown, true);
    cameraStage.addEventListener('wheel', personWheel, true);
    panoSurface.addEventListener('pointerdown', cameraBackgroundPointerDown, true);
    window.addEventListener('pointermove', mascotPointerMove);
    window.addEventListener('pointerup', mascotPointerUp);
    window.addEventListener('pointercancel', mascotPointerUp);
    window.addEventListener('pointermove', personPointerMove);
    window.addEventListener('pointerup', personPointerUp);
    window.addEventListener('pointercancel', personPointerUp);
    positionCameraControls();
    if (foregroundCanvas.style.display !== 'none') drawForeground();
  });
  closeButton.addEventListener('click', function () {
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    resetCameraProps();
    document.body.classList.remove('camera-open');
    openButton.style.display = '';
    if (experiencePage.classList.contains('active')) {
      quickSceneBar.style.display = 'flex';
    }
  });
  document.querySelector('#closeCameraMain').addEventListener('click', function () {
    closeButton.click();
  });

  document.querySelectorAll('#sceneList .scene').forEach(function (item) {
    item.addEventListener('click', function () {
      currentSceneId = item.getAttribute('data-id');
      if (foregroundCanvas.style.display !== 'none') drawForeground();
    });
  });

  function positionCameraControls() {
    var stage = document.querySelector('#cameraStage');
    var toolbar = document.querySelector('#cameraToolbar');
    if (!overlay.classList.contains('open')) return;

    var drawerOpen = propsDrawer.classList.contains('open');
    var viewportWidth = window.innerWidth;
    var viewportHeight = window.innerHeight;
    var gap = 10;
    var toolbarBottom = 12;
    var toolbarHeight;
    var shutterHeight;
    var shutterTop;
    var verticalMargin = 8;

    toolbar.style.left = '50%';
    toolbar.style.bottom = 'auto';
    toolbar.style.top = '';
    shutterButton.style.left = '50%';
    shutterButton.style.bottom = 'auto';
    shutterButton.style.top = '';
    toolbarHeight = toolbar.getBoundingClientRect().height;
    shutterHeight = shutterButton.getBoundingClientRect().height;
    var controlsHeight = shutterHeight + gap + toolbarHeight + toolbarBottom;
    var availableStageHeight = Math.max(
      120,
      viewportHeight - controlsHeight - verticalMargin * 2
    );
    var stageHeight = Math.min(viewportHeight * .68, availableStageHeight);
    var stageWidth = Math.min(
      viewportWidth * .72,
      1100,
      stageHeight * 16 / 9
    );
    stageHeight = Math.min(stageHeight, stageWidth * 9 / 16);
    stage.style.left = '50%';
    stage.style.top = Math.max(
      stageHeight / 2 + verticalMargin,
      (viewportHeight - controlsHeight) / 2
    ) + 'px';
    stage.style.width = stageWidth + 'px';
    stage.style.height = stageHeight + 'px';
    stage.style.maxHeight = 'none';
    stage.style.transform = 'translate(-50%, -50%)';
    var stageRect = stage.getBoundingClientRect();
    personLayers.forEach(applyPersonTransform);
    updateRotateHandlePosition();
    shutterTop = stageRect.bottom + gap;
    shutterButton.style.top = shutterTop + 'px';
    toolbar.style.top = (shutterTop + shutterHeight + gap) + 'px';

    propsDrawer.style.maxHeight = '';
    propsDrawer.style.left = '';
    propsDrawer.style.top = '';
    propsDrawer.style.right = '';
    propsDrawer.style.bottom = '';
    propsDrawer.style.width = '';
    propsDrawer.style.transform = '';

    closeButton.style.left = Math.max(8, stageRect.right - closeButton.offsetWidth - 12) + 'px';
    closeButton.style.top = Math.max(8, stageRect.top + 12) + 'px';

    if (!drawerOpen) {
      cameraLayoutMode = 'closed';
      propsDrawer.classList.remove('bottom-sheet');
      return;
    }

    var availableLeft = stageRect.left - 24 - gap;
    var sideWidth = Math.min(280, viewportWidth - 48, availableLeft);
    if (viewportWidth >= 768 && sideWidth >= 180) {
      cameraLayoutMode = 'side';
      propsDrawer.classList.remove('bottom-sheet');
      propsDrawer.style.width = sideWidth + 'px';
      propsDrawer.style.maxHeight = Math.min(viewportHeight * .82, viewportHeight - 32) + 'px';
      var drawerHeight = propsDrawer.getBoundingClientRect().height;
      var maxDrawerTop = Math.max(verticalMargin, shutterTop - drawerHeight - gap);
      propsDrawer.style.left = '24px';
      propsDrawer.style.top = Math.max(verticalMargin,
        Math.min(maxDrawerTop, (viewportHeight - drawerHeight) / 2)) + 'px';
      propsDrawer.style.right = 'auto';
      propsDrawer.style.bottom = 'auto';
      propsDrawer.style.transform = 'none';
      return;
    }

    cameraLayoutMode = 'bottom';
    propsDrawer.classList.add('bottom-sheet');
    var drawerWidth = Math.min(360, viewportWidth - 24);
    propsDrawer.style.width = drawerWidth + 'px';
    propsDrawer.style.maxHeight = Math.min(
      viewportHeight * .42,
      Math.max(60, shutterTop - verticalMargin * 2)
    ) + 'px';
    propsDrawer.style.left = getPropsDrawerLeft(drawerWidth) + 'px';
    propsDrawer.style.right = 'auto';
    propsDrawer.style.top = 'auto';
    propsDrawer.style.bottom = (viewportHeight - shutterTop + gap) + 'px';
    propsDrawer.style.transform = 'none';
  }

  window.addEventListener('resize', positionCameraControls);

  function drawForeground() {
    var rect = foregroundCanvas.getBoundingClientRect();
    var dpr = window.devicePixelRatio || 1;
    foregroundCanvas.width = Math.round(rect.width * dpr);
    foregroundCanvas.height = Math.round(rect.height * dpr);
    var ctx = foregroundCanvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, rect.width, rect.height);

    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, rect.width, rect.height);
    ctx.fillStyle = '#ff6b35';
    ctx.fillRect(0, 0, rect.width, Math.max(5, rect.height * .055));
    ctx.fillStyle = '#eef2ff';
    ctx.fillRect(0, rect.height * .055, rect.width, rect.height * .945);

    var sceneName = document.querySelector('#titleBar .sceneName').textContent || currentSceneId;
    var dateText = new Date().toLocaleDateString('zh-TW');
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ef4444';
    var pinFontSize = Math.max(16, rect.height * .28);
    ctx.font = '700 ' + pinFontSize + 'px sans-serif';
    var pinX = 18;
    var pinWidth = ctx.measureText('📍').width;
    var textX = pinX + pinWidth + 10;
    ctx.fillText('📍', pinX, rect.height * .56);

    var stampCenterX = rect.width - Math.min(78, rect.height * .72);
    var stampRadius = Math.min(30, rect.height * .28);
    var textRightLimit = stampCenterX - stampRadius - 16;
    var maxNameWidth = Math.max(0, Math.min(rect.width * .68, textRightLimit - textX));
    ctx.fillStyle = '#1f2937';
    ctx.font = '700 ' + Math.max(13, Math.min(22, rect.height * .21)) + 'px sans-serif';
    var compactName = sceneName;
    while (ctx.measureText(compactName).width > maxNameWidth && compactName.length > 2) {
      compactName = compactName.slice(0, -2) + '…';
    }
    ctx.fillText(compactName, textX, rect.height * .48);
    ctx.fillStyle = '#64748b';
    ctx.font = '500 ' + Math.max(12, Math.min(18, rect.height * .15)) + 'px sans-serif';
    ctx.fillText(dateText, textX, rect.height * .78);

    ctx.save();
    ctx.translate(stampCenterX, rect.height * .5);
    ctx.rotate(-.12);
    ctx.strokeStyle = '#ff6b35';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, stampRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ff6b35';
    ctx.font = '700 ' + Math.max(9, rect.height * .11) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('到此一遊', 0, 4);
    ctx.restore();
  }

  function setMode(mode) {
    if (mode === 'half') {
      modeHalf.classList.add('active');
      modeFull.classList.remove('active');
      foregroundCanvas.style.display = 'block';
      drawForeground();
    } else {
      modeFull.classList.add('active');
      modeHalf.classList.remove('active');
      foregroundCanvas.style.display = 'none';
    }
  }

  modeFull.addEventListener('click', function () { setMode('full'); });
  modeHalf.addEventListener('click', function () { setMode('half'); });
  window.addEventListener('resize', function () {
    if (foregroundCanvas.style.display !== 'none') drawForeground();
  });
  setMode('half');

  async function initMascot() {
    if (mascotCanvas.dataset.ready === 'true') return;
    mascotCanvas.dataset.ready = 'true';
    var rect = document.querySelector('#cameraStage').getBoundingClientRect();
    var dpr = window.devicePixelRatio || 1;
    mascotCanvas.width = Math.round(rect.width * dpr);
    mascotCanvas.height = Math.round(rect.height * dpr);

    try {
      var THREE = await import('https://esm.sh/three@0.160.0');
      var loaderModule = await import('https://esm.sh/three@0.160.0/examples/jsm/loaders/GLTFLoader.js');
      var GLTFLoader = loaderModule.GLTFLoader;

      mascotRenderer = new THREE.WebGLRenderer({
        canvas: mascotCanvas,
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true
      });
      mascotRenderer.setPixelRatio(dpr);
      mascotRenderer.setSize(rect.width, rect.height, false);
      mascotScene = new THREE.Scene();
      mascotCamera = new THREE.PerspectiveCamera(35, rect.width / rect.height, .1, 100);
      mascotCamera.position.set(0, 0, 7);
      mascotRenderer.render(mascotScene, mascotCamera);
      if (window.ResizeObserver) {
        var mascotResizeObserver = new ResizeObserver(function(entries) {
          var size = entries[0].contentRect;
          if (size.width <= 0 || size.height <= 0) return;
          mascotRenderer.setSize(size.width, size.height, false);
          mascotCamera.aspect = size.width / size.height;
          mascotCamera.updateProjectionMatrix();
          mascotInstances.forEach(updateMascotObject);
          mascotRenderer.render(mascotScene, mascotCamera);
        });
        mascotResizeObserver.observe(document.querySelector('#cameraStage'));
      }
      mascotScene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 2.5));
      var keyLight = new THREE.DirectionalLight(0xffffff, 2);
      keyLight.position.set(3, 5, 4);
      mascotScene.add(keyLight);
      mascotCanvas._three = { THREE: THREE, GLTFLoader: GLTFLoader };

      window.__renderMascot = function () {
        mascotRenderer.render(mascotScene, mascotCamera);
      };
      mascotVisibleNow = mascotInstances.length > 0;
      mascotCanvas.style.display = mascotVisibleNow ? 'block' : 'none';
      mascotCanvas.style.pointerEvents = mascotVisibleNow ? 'auto' : 'none';
      if (mascotVisibleNow) renderMascotLoop();
    } catch (error) {
      mascotCanvas.dataset.ready = 'false';
      console.error('Three.js 吉祥物初始化失敗:', error);
      mascotVisibleNow = false;
    }
  }

  function renderMascotLoop() {
    if (mascotRenderLoopActive || !mascotRenderer || !mascotScene || !mascotCamera) return;
    mascotRenderLoopActive = true;
    function renderFrame() {
      if (!mascotVisibleNow) {
        mascotRenderLoopActive = false;
        return;
      }
      mascotRenderer.render(mascotScene, mascotCamera);
      requestAnimationFrame(renderFrame);
    }
    renderFrame();
  }

  function normalizeRotation(angle) {
    return ((Number(angle) % 360) + 360) % 360;
  }

  function getCameraObjectScreenCenter(selection) {
    if (!selection) return null;
    if (selection.type === 'person' && selection.instance &&
        personLayers.indexOf(selection.instance) !== -1) {
      var personRect = selection.instance.element.getBoundingClientRect();
      return {
        x: personRect.left + personRect.width / 2,
        y: personRect.top + personRect.height / 2
      };
    }
    if (selection.type !== 'mascot' || !selection.instance ||
        !selection.instance.object || !mascotCamera ||
        !mascotCanvas._three) {
      return null;
    }
    var THREE = mascotCanvas._three.THREE;
    var canvasRect = mascotCanvas.getBoundingClientRect();
    var bounds = new THREE.Box3().setFromObject(selection.instance.object);
    if (bounds.isEmpty()) return null;
    var center = new THREE.Vector3();
    bounds.getCenter(center);
    center.project(mascotCamera);
    return {
      x: canvasRect.left + (center.x * .5 + .5) * canvasRect.width,
      y: canvasRect.top + (-center.y * .5 + .5) * canvasRect.height
    };
  }

  function updateRotateHandlePosition() {
    if (!selectedCameraObject || !overlay.classList.contains('open')) {
      objectRotateHandle.hidden = true;
      return;
    }
    var stageRect = document.querySelector('#cameraStage').getBoundingClientRect();
    if (!stageRect.width || !stageRect.height) {
      objectRotateHandle.hidden = true;
      return;
    }
    var center = getCameraObjectScreenCenter(selectedCameraObject);
    if (!center) {
      objectRotateHandle.hidden = true;
      return;
    }
    var handleX = center.x;
    var handleY;
    if (selectedCameraObject.type === 'person') {
      handleY = selectedCameraObject.instance.element.getBoundingClientRect().top - 12;
    } else {
      var THREE = mascotCanvas._three.THREE;
      var canvasRect = mascotCanvas.getBoundingClientRect();
      var bounds = new THREE.Box3().setFromObject(
        selectedCameraObject.instance.object
      );
      var top = bounds.getCenter(new THREE.Vector3());
      top.y = bounds.max.y;
      top.project(mascotCamera);
      handleX = canvasRect.left + (top.x * .5 + .5) * canvasRect.width;
      handleY = canvasRect.top + (-top.y * .5 + .5) * canvasRect.height - 12;
    }
    var halfHandle = 18;
    handleX = Math.max(
      stageRect.left + halfHandle,
      Math.min(stageRect.right - halfHandle, handleX)
    );
    handleY = Math.max(
      stageRect.top + halfHandle,
      Math.min(stageRect.bottom - halfHandle, handleY)
    );
    objectRotateHandle.style.left = (handleX - stageRect.left) + 'px';
    objectRotateHandle.style.top = (handleY - stageRect.top) + 'px';
    objectRotateHandle.hidden = false;
  }

  function updateRotationControls() {
    var controls = document.querySelector('#objectRotationControls');
    var personRow = document.querySelector('#personRotationRow');
    var mascotYRow = document.querySelector('#mascotYRotationRow');
    var mascotZRow = document.querySelector('#mascotZRotationRow');
    var title = document.querySelector('#objectRotationTitle');
    var isPerson = selectedCameraObject &&
      selectedCameraObject.type === 'person' &&
      selectedCameraObject.instance === selectedPerson &&
      personLayers.indexOf(selectedPerson) !== -1;
    var isMascot = selectedCameraObject &&
      selectedCameraObject.type === 'mascot' &&
      selectedCameraObject.instance &&
      mascotInstances.indexOf(selectedCameraObject.instance) !== -1;

    var rotationSlot = document.querySelector(
      isMascot ? '#mascotRotationSlot' : '#personRotationSlot'
    );
    if ((isPerson || isMascot) && rotationSlot &&
        controls.parentNode !== rotationSlot) {
      rotationSlot.appendChild(controls);
    }
    controls.hidden = !isPerson && !isMascot;
    personRow.hidden = !isPerson;
    mascotYRow.hidden = !isMascot;
    mascotZRow.hidden = !isMascot;
    personLayers.forEach(function(person) {
      person.element.classList.toggle(
        'camera-object-selected',
        person === selectedPerson && isPerson
      );
    });
    syncPersonControls();
    personSizeInput.disabled = !isPerson;
    personRotationInput.disabled = !isPerson;
    mascotSizeInput.disabled = !isMascot;
    mascotRotationYInput.disabled = !isMascot;
    mascotRotationZInput.disabled = !isMascot;
    if (isPerson) {
      title.textContent = '上傳人物旋轉角度';
      personRotationInput.value = String(Math.round(selectedPerson.rotation));
      personRotationValue.textContent =
        Math.round(selectedPerson.rotation) + '°';
    } else if (isMascot) {
      mascotSizeInput.value = String(selectedCameraObject.instance.scale);
      updateSizeValue(mascotSizeInput, mascotSizeValue);
      title.textContent = '3D 模型旋轉角度';
      mascotRotationYInput.value =
        String(Math.round(selectedCameraObject.instance.rotationY || 0));
      mascotRotationZInput.value =
        String(Math.round(selectedCameraObject.instance.rotationZ || 0));
      mascotRotationYValue.textContent =
        mascotRotationYInput.value + '°';
      mascotRotationZValue.textContent =
        mascotRotationZInput.value + '°';
    }
    updateRotateHandlePosition();
  }

  function setPersonRotation(angle, person) {
    person = person || selectedPerson;
    if (!person || personLayers.indexOf(person) === -1) return;
    person.rotation = Math.max(0, Math.min(360, Number(angle) || 0));
    if (person === selectedPerson) {
      personRotationInput.value = String(Math.round(person.rotation));
      personRotationValue.textContent =
        Math.round(person.rotation) + '°';
    }
    applyPersonTransform(person);
  }

  function setMascotRotation(axis, angle, instance) {
    instance = instance || selectedMascot;
    if (!instance) return;
    var normalizedAngle = normalizeRotation(angle);
    if (axis === 'y') {
      instance.rotationY = normalizedAngle;
      mascotRotationYInput.value = String(Math.round(normalizedAngle));
      mascotRotationYValue.textContent =
        mascotRotationYInput.value + '°';
    } else {
      instance.rotationZ = normalizedAngle;
      mascotRotationZInput.value = String(Math.round(normalizedAngle));
      mascotRotationZValue.textContent =
        mascotRotationZInput.value + '°';
    }
    updateMascotObject(instance);
  }

  function beginObjectRotation(event) {
    if (!selectedCameraObject) return;
    event.preventDefault();
    event.stopPropagation();
    var center = getCameraObjectScreenCenter(selectedCameraObject);
    if (!center) return;
    var pointerAngle = Math.atan2(
      event.clientY - center.y,
      event.clientX - center.x
    ) * 180 / Math.PI;
    var startingRotation = selectedCameraObject.type === 'person'
      ? selectedCameraObject.instance.rotation
      : selectedCameraObject.instance.rotationZ || 0;
    rotationDragState = {
      selection: selectedCameraObject,
      center: center,
      lastPointerAngle: pointerAngle,
      totalDelta: 0,
      startingRotation: startingRotation
    };
  }

  function updateObjectRotation(event) {
    if (!rotationDragState) return;
    var pointerAngle = Math.atan2(
      event.clientY - rotationDragState.center.y,
      event.clientX - rotationDragState.center.x
    ) * 180 / Math.PI;
    var delta = pointerAngle - rotationDragState.lastPointerAngle;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    rotationDragState.totalDelta += delta;
    rotationDragState.lastPointerAngle = pointerAngle;
    var angle = normalizeRotation(
      rotationDragState.startingRotation + rotationDragState.totalDelta
    );
    if (rotationDragState.selection.type === 'person') {
      setPersonRotation(angle, rotationDragState.selection.instance);
    } else {
      setMascotRotation(
        'z',
        angle,
        rotationDragState.selection.instance
      );
    }
    event.preventDefault();
  }

  function endObjectRotation() {
    rotationDragState = null;
  }

  function selectPersonObject(person) {
    if (!person || personLayers.indexOf(person) === -1) return;
    setSelectedMascot(null);
    selectedPerson = person;
    personState = person;
    selectedCameraObject = { type: 'person', instance: person };
    bringPersonToFront(person);
    person.element.classList.add('camera-object-selected');
    updateRotationControls();
  }

  function clearCameraObjectSelection() {
    setSelectedMascot(null);
    personLayers.forEach(function(person) {
      person.element.classList.remove('camera-object-selected');
    });
    selectedPerson = null;
    personState = { x: 0, y: 0, scale: .25, rotation: 0 };
    selectedCameraObject = null;
    updateRotationControls();
  }

  function clampMascotPosition(instance) {
    if (!instance) return;
    instance.x = Math.max(0, Math.min(1, instance.x));
    instance.y = Math.max(0, Math.min(1, instance.y));
  }

  function updateMascotObject(instance) {
    if (!instance || !instance.object) return;
    var THREE = mascotCanvas._three && mascotCanvas._three.THREE;
    if (!THREE || !mascotCamera) return;
    var distance = mascotCamera.position.z - instance.object.position.z;
    var halfHeight = Math.tan(THREE.MathUtils.degToRad(mascotCamera.fov / 2)) * distance;
    var halfWidth = halfHeight * mascotCamera.aspect;
    instance.object.position.set(
      (instance.x - .5) * halfWidth * 2,
      (.5 - instance.y) * halfHeight * 2,
      0
    );
    instance.object.scale.setScalar(instance.scale);
    instance.object.rotation.y =
      normalizeRotation(instance.rotationY || 0) * Math.PI / 180;
    instance.object.rotation.z =
      -normalizeRotation(instance.rotationZ || 0) * Math.PI / 180;
    if (selectedCameraObject &&
        selectedCameraObject.type === 'mascot' &&
        selectedCameraObject.instance === instance) {
      updateRotateHandlePosition();
    }
  }

  function createFallbackMascot(name) {
    var THREE = mascotCanvas._three.THREE;
    var group = new THREE.Group();
    var colors = name === '海綿寶寶'
      ? [0xffd166, 0x72b7ff]
      : name === '班森.blender'
        ? [0x9b5de5, 0xf15bb5]
        : [0x84cc16, 0xf97316];
    var body = new THREE.Mesh(
      new THREE.SphereGeometry(.55, 24, 16),
      new THREE.MeshStandardMaterial({ color: colors[0], roughness: .4 })
    );
    var head = new THREE.Mesh(
      new THREE.BoxGeometry(.78, .78, .78),
      new THREE.MeshStandardMaterial({ color: colors[1], roughness: .45 })
    );
    head.position.y = .85;
    group.add(body, head);
    return group;
  }

  function prepareMascotGroup(group) {
    if (!mascotCanvas._three || !group) return;
    var THREE = mascotCanvas._three.THREE;
    group.updateWorldMatrix(true, true);
    var box = new THREE.Box3();
    var visibleMeshes = [];
    group.traverse(function(child) {
      if (child.isMesh && child.visible) {
        visibleMeshes.push(child);
      }
    });
    visibleMeshes.forEach(function(mesh) {
      var meshBox = new THREE.Box3().setFromObject(mesh);
      if (!meshBox.isEmpty()) box.union(meshBox);
    });
    if (box.isEmpty()) box.setFromObject(group);
    var size = new THREE.Vector3();
    var center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    size.multiplyScalar(.85);
    group.position.sub(center);
    group.position.y -= size.y * .25;

    var collider = new THREE.Mesh(
      new THREE.BoxGeometry(
        Math.max(.8, size.x * 1.08),
        Math.max(1.2, size.y * 1.08),
        Math.max(.8, size.z * 1.08)
      ),
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false
      })
    );
    collider.position.copy(center);
    group.add(collider);
    collider.userData.rootGroup = group;

    group.traverse(function(child) {
      if (child.isMesh) child.userData.rootGroup = group;
    });

    var ring = new THREE.Mesh(
      new THREE.RingGeometry(.72, .82, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: .55,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -Math.max(.8, size.y * .55);
    ring.visible = false;
    ring.name = 'mascotSelectionRing';
    group.add(ring);
  }

  function setSelectedMascot(instance) {
    mascotInstances.forEach(function(item) {
      if (!item.object) return;
      var ring = item.object.getObjectByName('mascotSelectionRing');
      if (ring) ring.visible = item === instance;
    });
    document.querySelectorAll('.mascotAdd').forEach(function(button) {
      button.classList.toggle(
        'selected',
        !!instance && button.getAttribute('data-model') === instance.name
      );
    });
    selectedMascot = instance;
    if (instance) {
      personLayers.forEach(function(person) {
        person.element.classList.remove('camera-object-selected');
      });
      selectedPerson = null;
      personState = { x: 0, y: 0, scale: .25, rotation: 0 };
      selectedCameraObject = { type: 'mascot', instance: instance };
    } else if (selectedCameraObject &&
        selectedCameraObject.type === 'mascot') {
      selectedCameraObject = null;
    }
    updateRotationControls();
  }

  function getMascotModelTemplate(name) {
    if (!mascotModelCache[name]) {
      var fileName = name === '香菸軍'
        ? '香菸軍.glb'
        : name === '海綿寶寶'
          ? '海綿寶寶.glb'
          : '班森.blender.glb';
      var GLTFLoader = mascotCanvas._three.GLTFLoader;
      mascotModelCache[name] = new GLTFLoader().loadAsync(fileName)
        .then(function(gltf) {
          return gltf.scene;
        })
        .catch(function(error) {
          console.warn('吉祥物模型載入失敗，使用幾何備援:', error);
          return createFallbackMascot(name);
        });
    }
    return mascotModelCache[name];
  }

  async function addMascot(name) {
    var clearVersion = mascotClearVersion;
    await initMascot();
    if (clearVersion !== mascotClearVersion || !mascotCanvas._three) return;
    var instance = {
      name: name,
      x: .72 + mascotInstances.length * .04,
      y: .62,
      scale: Number(mascotSizeInput.value),
      rotationY: 0,
      rotationZ: 0,
      baseObject: null,
      object: null
    };
    clampMascotPosition(instance);
    instance.baseObject = await getMascotModelTemplate(name);
    if (clearVersion !== mascotClearVersion) return;
    instance.object = instance.baseObject.clone(true);
    prepareMascotGroup(instance.object);
    mascotInstances.push(instance);
    setSelectedMascot(instance);
    mascotScene.add(instance.object);
    updateMascotObject(instance);
    mascotVisibleNow = true;
    mascotCanvas.style.display = 'block';
    mascotCanvas.style.pointerEvents = 'auto';
    setMascotCanvasPanning(true);
    updateRotationControls();
    renderMascotLoop();
  }

  function copySelectedMascot() {
    var source = selectedMascot;
    if (!source || !source.object) {
      source = mascotInstances[mascotInstances.length - 1];
    }
    if (!source || !source.object || !mascotScene || !mascotCanvas._three) return;
    var rect = mascotCanvas.getBoundingClientRect();
    var offsetX = rect.width > 0 ? 20 / rect.width : .04;
    var offsetY = rect.height > 0 ? 20 / rect.height : .04;
    var sourceTemplate = source.baseObject || source.object;
    var copyObject = sourceTemplate.clone(true);
    copyObject.quaternion.copy(source.object.quaternion);
    var copy = {
      name: source.name,
      x: source.x + offsetX <= 1 ? source.x + offsetX : Math.max(0, source.x - offsetX),
      y: source.y + offsetY <= 1 ? source.y + offsetY : Math.max(0, source.y - offsetY),
      scale: source.scale,
      rotationY: source.rotationY || 0,
      rotationZ: source.rotationZ || 0,
      baseObject: source.baseObject || sourceTemplate,
      object: copyObject
    };
    prepareMascotGroup(copy.object);
    clampMascotPosition(copy);
    mascotInstances.push(copy);
    setSelectedMascot(copy);
    mascotScene.add(copy.object);
    updateMascotObject(copy);
    mascotSizeInput.value = String(copy.scale);
    mascotScale = copy.scale;
    updateSizeValue(mascotSizeInput, mascotSizeValue);
    mascotVisibleNow = true;
    mascotCanvas.style.display = 'block';
    mascotCanvas.style.pointerEvents = 'auto';
    setMascotCanvasPanning(true);
    updateRotationControls();
    renderMascotLoop();
  }

  function clearMascots() {
    mascotClearVersion++;
    setMascotCanvasPanning(true);
    mascotDraggingInstance = null;
    mascotLastPointer = null;
    setSelectedMascot(null);
    mascotInstances.forEach(function(instance) {
      if (mascotScene && instance.object) mascotScene.remove(instance.object);
    });
    mascotInstances = [];
    mascotVisibleNow = mascotInstances.length > 0;
    mascotScale = .25;
    mascotSizeInput.value = '0.25';
    updateSizeValue(mascotSizeInput, mascotSizeValue);
    mascotCanvas.style.pointerEvents = 'none';
    mascotCanvas.style.display = 'none';
    updateRotationControls();
  }

  var mascotDraggingInstance = null;
  var mascotLastPointer = null;
  function mascotPointerDown(event) {
    mascotDraggingInstance = null;
    mascotLastPointer = null;
    personDraggingLayer = null;
    if (!mascotVisibleNow || !mascotInstances.length) {
      setMascotCanvasPanning(true);
      clearCameraObjectSelection();
      return;
    }
    var rect = mascotCanvas.getBoundingClientRect();
    var pointerX = (event.clientX - rect.left) / rect.width;
    var pointerY = (event.clientY - rect.top) / rect.height;
    var hitInstance = null;
    try {
      var THREE = mascotCanvas._three.THREE;
      var mouse = new THREE.Vector2(
        pointerX * 2 - 1,
        -(pointerY * 2 - 1)
      );
      var raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(mouse, mascotCamera);
      var hits = raycaster.intersectObjects(mascotScene.children, true);
      for (var h = 0; h < hits.length; h++) {
        var root = hits[h].object.userData.rootGroup;
        if (root) {
          mascotInstances.forEach(function(instance) {
            if (instance.object === root) hitInstance = instance;
          });
          if (hitInstance) break;
        }
      }
    } catch (error) {}
    if (!hitInstance) {
      for (var i = mascotInstances.length - 1; i >= 0; i--) {
        var instance = mascotInstances[i];
        if (Math.abs(pointerX - instance.x) < .12 && Math.abs(pointerY - instance.y) < .16) {
          hitInstance = instance;
        }
      }
    }
    if (hitInstance) {
      setMascotCanvasPanning(false);
      event.preventDefault();
      mascotDraggingInstance = hitInstance;
      setSelectedMascot(hitInstance);
      mascotLastPointer = { x: pointerX, y: pointerY };
    } else {
      mascotDraggingInstance = null;
      mascotLastPointer = null;
      setMascotCanvasPanning(true);
      clearCameraObjectSelection();
    }
  }
  function mascotPointerMove(event) {
    if (!mascotDraggingInstance || !mascotLastPointer) return;
    var rect = mascotCanvas.getBoundingClientRect();
    var pointerX = (event.clientX - rect.left) / rect.width;
    var pointerY = (event.clientY - rect.top) / rect.height;
    mascotDraggingInstance.x += pointerX - mascotLastPointer.x;
    mascotDraggingInstance.y += pointerY - mascotLastPointer.y;
    mascotLastPointer = { x: pointerX, y: pointerY };
    clampMascotPosition(mascotDraggingInstance);
    updateMascotObject(mascotDraggingInstance);
  }
  function mascotPointerUp() {
    mascotDraggingInstance = null;
    mascotLastPointer = null;
  }

  async function resizePhoto(file) {
    var image = await new Promise(function (resolve, reject) {
      var objectUrl = URL.createObjectURL(file);
      var imageElement = new Image();
      imageElement.onload = function () {
        URL.revokeObjectURL(objectUrl);
        resolve(imageElement);
      };
      imageElement.onerror = function () {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('圖片讀取失敗'));
      };
      imageElement.src = objectUrl;
    });

    var scale = Math.min(1, 800 / Math.max(image.naturalWidth, image.naturalHeight));
    var width = Math.max(1, Math.round(image.naturalWidth * scale));
    var height = Math.max(1, Math.round(image.naturalHeight * scale));
    var canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    var ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0, width, height);
    return canvas;
  }

  var selfieSegmentation = null;
  function getSelfieSegmentation() {
    if (!window.SelfieSegmentation) {
      throw new Error('MediaPipe Selfie Segmentation 尚未載入');
    }
    if (!selfieSegmentation) {
      selfieSegmentation = new window.SelfieSegmentation({
        locateFile: function (file) {
          return 'https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/' + file;
        }
      });
      selfieSegmentation.setOptions({
        selfieMode: false,
        modelSelection: 1
      });
    }
    return selfieSegmentation;
  }

  function removePersonBackground(sourceCanvas) {
    var segmenter = getSelfieSegmentation();
    return new Promise(function (resolve, reject) {
      var completed = false;
      segmenter.onResults(function (results) {
        if (completed) return;
        completed = true;
        try {
          var width = sourceCanvas.width;
          var height = sourceCanvas.height;
          var maskCanvas = document.createElement('canvas');
          maskCanvas.width = width;
          maskCanvas.height = height;
          var maskCtx = maskCanvas.getContext('2d');
          maskCtx.drawImage(results.segmentationMask, 0, 0, width, height);

          var outputCanvas = document.createElement('canvas');
          outputCanvas.width = width;
          outputCanvas.height = height;
          var outputCtx = outputCanvas.getContext('2d');
          outputCtx.drawImage(sourceCanvas, 0, 0);

          var pixels = outputCtx.getImageData(0, 0, width, height);
          var maskPixels = maskCtx.getImageData(0, 0, width, height);
          for (var i = 0; i < pixels.data.length; i += 4) {
            var maskValue = maskPixels.data[i];
            if (maskValue < 64) {
              pixels.data[i + 3] = 0;
            } else {
              pixels.data[i + 3] = Math.round((maskValue - 64) * 255 / 191);
            }
          }
          outputCtx.putImageData(pixels, 0, 0);

          outputCanvas.toBlob(function (blob) {
            if (!blob) {
              reject(new Error('透明 PNG 輸出失敗'));
              return;
            }
            resolve(blob);
          }, 'image/png');
        } catch (error) {
          reject(error);
        }
      });

      segmenter.send({ image: sourceCanvas }).catch(reject);
    });
  }

  async function trimTransparentBlob(blob) {
    var sourceUrl = URL.createObjectURL(blob);
    try {
      var source = await new Promise(function(resolve, reject) {
        var image = new Image();
        image.onload = function() { resolve(image); };
        image.onerror = function() { reject(new Error('去背圖片讀取失敗')); };
        image.src = sourceUrl;
      });
      var scanCanvas = document.createElement('canvas');
      scanCanvas.width = source.naturalWidth;
      scanCanvas.height = source.naturalHeight;
      var scanContext = scanCanvas.getContext('2d', { willReadFrequently: true });
      scanContext.drawImage(source, 0, 0);
      var pixels = scanContext.getImageData(0, 0, scanCanvas.width, scanCanvas.height);
      var left = scanCanvas.width;
      var top = scanCanvas.height;
      var right = -1;
      var bottom = -1;
      for (var y = 0; y < scanCanvas.height; y++) {
        for (var x = 0; x < scanCanvas.width; x++) {
          if (pixels.data[(y * scanCanvas.width + x) * 4 + 3] > 10) {
            left = Math.min(left, x);
            top = Math.min(top, y);
            right = Math.max(right, x);
            bottom = Math.max(bottom, y);
          }
        }
      }
      if (right < left || bottom < top) {
        throw new Error('沒有偵測到人物，請選擇人物清晰的照片');
      }

      var width = right - left + 1;
      var height = bottom - top + 1;
      var trimmedCanvas = document.createElement('canvas');
      trimmedCanvas.width = width;
      trimmedCanvas.height = height;
      var trimmedContext = trimmedCanvas.getContext('2d', {
        willReadFrequently: true
      });
      trimmedContext.drawImage(
        source, left, top, width, height, 0, 0, width, height
      );
      var trimmedPixels = trimmedContext.getImageData(0, 0, width, height);
      var alphaMask = new Uint8Array(width * height);
      for (var pixelIndex = 0; pixelIndex < alphaMask.length; pixelIndex++) {
        alphaMask[pixelIndex] = trimmedPixels.data[pixelIndex * 4 + 3];
      }
      var trimmedBlob = await new Promise(function(resolve, reject) {
        trimmedCanvas.toBlob(function(result) {
          if (result) resolve(result);
          else reject(new Error('透明人物圖片裁切失敗'));
        }, 'image/png');
      });
      return {
        blob: trimmedBlob,
        width: width,
        height: height,
        alphaMask: alphaMask
      };
    } finally {
      URL.revokeObjectURL(sourceUrl);
    }
  }

  function getPersonOffset(sourcePerson) {
    var frameRect = cameraStage.getBoundingClientRect();
    var x = (sourcePerson ? sourcePerson.x : 0) + 25;
    var y = (sourcePerson ? sourcePerson.y : 0) + 25;
    if (Math.abs(x) > frameRect.width * .4 ||
        Math.abs(y) > frameRect.height * .4) {
      x = -Math.min(25, frameRect.width * .2);
      y = -Math.min(25, frameRect.height * .2);
    }
    return { x: x, y: y };
  }

  function updatePersonLayerOrder() {
    personLayers.forEach(function(person) {
      person.element.style.zIndex = '11';
    });
  }

  function bringPersonToFront(person) {
    var index = personLayers.indexOf(person);
    if (index < 0) return;
    personLayers.splice(index, 1);
    personLayers.push(person);
    cameraStage.appendChild(person.element);
    updatePersonLayerOrder();
  }

  function updatePersonManagementControls() {
    syncPersonControls();
  }

  function createPersonElement() {
    var element = personImage.cloneNode(false);
    element.removeAttribute('id');
    element.setAttribute('alt', '去背人物');
    element.removeAttribute('aria-hidden');
    element.className = 'personLayerImage';
    return element;
  }

  function waitForPersonElement(element, url) {
    return new Promise(function(resolve, reject) {
      element.onload = function() { resolve(element); };
      element.onerror = function() { reject(new Error('人物圖層載入失敗')); };
      element.src = url;
      if (element.complete && element.naturalWidth > 0) resolve(element);
    });
  }

  async function createPersonLayer(trimmed, sourcePerson) {
    var element = createPersonElement();
    var url = sourcePerson ? sourcePerson.url : URL.createObjectURL(trimmed.blob);
    var image = sourcePerson ? sourcePerson.image : element;
    var layer = null;
    try {
      await waitForPersonElement(element, url);
      var offset = getPersonOffset(sourcePerson || personLayers[personLayers.length - 1]);
      layer = {
        element: element,
        image: image,
        url: url,
        alphaMask: sourcePerson ? sourcePerson.alphaMask : trimmed.alphaMask,
        alphaWidth: sourcePerson ? sourcePerson.alphaWidth : trimmed.width,
        alphaHeight: sourcePerson ? sourcePerson.alphaHeight : trimmed.height,
        x: offset.x,
        y: offset.y,
        scale: sourcePerson ? sourcePerson.scale : .25,
        rotation: sourcePerson ? sourcePerson.rotation : 0
      };
      personLayers.push(layer);
      cameraStage.appendChild(element);
      applyPersonTransform(layer);
      selectPersonObject(layer);
      return layer;
    } catch (error) {
      element.remove();
      if (layer) {
        var index = personLayers.indexOf(layer);
        if (index >= 0) personLayers.splice(index, 1);
        if (selectedPerson === layer) {
          selectedPerson = null;
          personState = { x: 0, y: 0, scale: .25, rotation: 0 };
        }
        if (selectedCameraObject &&
            selectedCameraObject.type === 'person' &&
            selectedCameraObject.instance === layer) {
          selectedCameraObject = null;
        }
        releasePersonUrl(layer);
        updateRotationControls();
        updatePersonManagementControls();
      } else if (!sourcePerson) {
        URL.revokeObjectURL(url);
      }
      throw error;
    }
  }

  function releasePersonUrl(person) {
    if (person.url && !personLayers.some(function(layer) {
      return layer.url === person.url;
    })) {
      URL.revokeObjectURL(person.url);
    }
  }

  function removePersonLayer(person) {
    var index = personLayers.indexOf(person);
    if (index < 0) return;
    if (personDraggingLayer === person) personDraggingLayer = null;
    personLayers.splice(index, 1);
    person.element.remove();
    if (selectedPerson === person) {
      selectedPerson = null;
      personState = { x: 0, y: 0, scale: .25, rotation: 0 };
      if (selectedCameraObject &&
          selectedCameraObject.type === 'person') {
        selectedCameraObject = null;
      }
      updateRotationControls();
    }
    releasePersonUrl(person);
    updatePersonManagementControls();
  }

  function clearAllPeople() {
    var urls = [];
    personDraggingLayer = null;
    personLayers.forEach(function(person) {
      person.element.remove();
      if (person.url && urls.indexOf(person.url) === -1) urls.push(person.url);
    });
    personLayers = [];
    selectedPerson = null;
    personState = { x: 0, y: 0, scale: .25, rotation: 0 };
    if (selectedCameraObject &&
        selectedCameraObject.type === 'person') {
      selectedCameraObject = null;
    }
    urls.forEach(function(url) { URL.revokeObjectURL(url); });
    updateRotationControls();
    updatePersonManagementControls();
  }

  function copySelectedPerson() {
    if (!selectedPerson) return;
    createPersonLayer(null, selectedPerson).catch(function(error) {
      console.error('複製人物失敗:', error);
      showCustomAlert('複製人物失敗：' + error.message);
    });
  }

  function removeOrClearPeople() {
    if (selectedPerson) {
      removePersonLayer(selectedPerson);
    } else if (personLayers.length) {
      clearAllPeople();
    }
  }

  personUpload.addEventListener('change', async function() {
    var files = Array.from(personUpload.files || []);
    if (!files.length) {
      personUpload.value = '';
      return;
    }
    var succeeded = 0;
    var failed = 0;
    personUpload.disabled = true;
    document.querySelector('#uploadLabel').classList.add('upload-disabled');
    document.querySelector('#uploadLabel').setAttribute('aria-disabled', 'true');
    try {
      var fileIndex = 0;
      for (var file of files) {
        fileIndex++;
        removalStatus.textContent =
          '去背處理中 (' + fileIndex + '/' + files.length + ')...';
        try {
          var resizedCanvas = await resizePhoto(file);
          var transparentBlob = await removePersonBackground(resizedCanvas);
          var trimmed = await trimTransparentBlob(transparentBlob);
          await createPersonLayer(trimmed, null);
          succeeded++;
        } catch (error) {
          failed++;
          console.error('第 ' + fileIndex + ' 張人物去背失敗:', error);
        }
      }
    } finally {
      personUpload.value = '';
      personUpload.disabled = false;
      document.querySelector('#uploadLabel').classList.remove('upload-disabled');
      document.querySelector('#uploadLabel').removeAttribute('aria-disabled');
    }
    if (failed) {
      removalStatus.textContent =
        '完成 ' + succeeded + ' 張，' + failed + ' 張失敗';
      showCustomAlert(
        '已新增 ' + succeeded + ' 位人物，另有 ' + failed +
        ' 張照片去背失敗；請確認照片清晰且包含人物。'
      );
    } else {
      removalStatus.textContent = '已新增 ' + succeeded + ' 位人物';
    }
  });

  function applyPersonTransform(person) {
    person = person || selectedPerson;
    if (!person || personLayers.indexOf(person) === -1) return;
    var frameRect = cameraStage.getBoundingClientRect();
    var element = person.element;
    var naturalRatio = person.image.naturalHeight && person.image.naturalWidth
      ? person.image.naturalHeight / person.image.naturalWidth
      : .75;
    var baseHeight = element.offsetHeight || Math.min(
      frameRect.height * .8,
      260 * naturalRatio
    );
    var imageHeight = baseHeight * person.scale;
    var xLimit = frameRect.width / 2;
    var minY = -20 - (baseHeight - imageHeight) / 2;
    var maxY = frameRect.height - 20 - imageHeight / 2;
    person.x = Math.max(-xLimit, Math.min(xLimit, person.x));
    person.y = Math.max(minY, Math.min(maxY, person.y));
    element.style.left = 'calc(50% + ' + person.x + 'px)';
    element.style.bottom = (20 + person.y) + 'px';
    element.style.transform =
      'translateX(-50%) rotate(' + person.rotation + 'deg) scale(' +
      person.scale + ')';
    if (selectedCameraObject &&
        selectedCameraObject.type === 'person' &&
        selectedCameraObject.instance === person) {
      updateRotateHandlePosition();
    }
  }

  var personDraggingLayer = null;
  var personLastX = 0;
  var personLastY = 0;

  function hitTestPerson(clientX, clientY) {
    for (var index = personLayers.length - 1; index >= 0; index--) {
      var person = personLayers[index];
      var element = person.element;
      var rect = element.getBoundingClientRect();
      var width = element.offsetWidth;
      var height = element.offsetHeight;
      if (!width || !height || !person.scale) continue;
      var deltaX = clientX - (rect.left + rect.width / 2);
      var deltaY = clientY - (rect.top + rect.height / 2);
      var radians = person.rotation * Math.PI / 180;
      var localX =
        (deltaX * Math.cos(radians) + deltaY * Math.sin(radians)) /
          person.scale + width / 2;
      var localY =
        (-deltaX * Math.sin(radians) + deltaY * Math.cos(radians)) /
          person.scale + height / 2;
      if (localX < 0 || localY < 0 || localX >= width || localY >= height) continue;
      var pixelX = Math.min(
        person.alphaWidth - 1,
        Math.floor(localX / width * person.alphaWidth)
      );
      var pixelY = Math.min(
        person.alphaHeight - 1,
        Math.floor(localY / height * person.alphaHeight)
      );
      if (person.alphaMask[pixelY * person.alphaWidth + pixelX] > 20) {
        return person;
      }
    }
    return null;
  }

  function personPointerDown(event) {
    if (event.target === objectRotateHandle ||
        event.target === shutterButton ||
        (event.target.closest && event.target.closest('#cameraToolbar'))) {
      return;
    }
    var person = hitTestPerson(event.clientX, event.clientY);
    if (!person) {
      if (event.target.classList &&
          event.target.classList.contains('personLayerImage')) {
        event.preventDefault();
        event.stopPropagation();
        if (mascotVisibleNow && mascotInstances.length) {
          mascotPointerDown(event);
        } else {
          clearCameraObjectSelection();
        }
      }
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    personDraggingLayer = person;
    selectPersonObject(person);
    personLastX = event.clientX;
    personLastY = event.clientY;
    setMascotCanvasPanning(false);
  }

  function cameraBackgroundPointerDown(event) {
    if (!overlay.classList.contains('open')) return;
    var rect = cameraStage.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) {
      return;
    }
    clearCameraObjectSelection();
  }

  function personPointerMove(event) {
    if (!personDraggingLayer) return;
    personDraggingLayer.x += event.clientX - personLastX;
    personDraggingLayer.y -= event.clientY - personLastY;
    personLastX = event.clientX;
    personLastY = event.clientY;
    applyPersonTransform(personDraggingLayer);
  }

  function personPointerUp() {
    personDraggingLayer = null;
    if (!mascotDraggingInstance) setMascotCanvasPanning(true);
  }

  function personWheel(event) {
    var person = hitTestPerson(event.clientX, event.clientY);
    if (!person) return;
    event.preventDefault();
    selectPersonObject(person);
    person.scale = Math.max(.3, Math.min(2.5, person.scale - event.deltaY * .001));
    personSizeInput.value = String(person.scale);
    person.scale = Number(personSizeInput.value);
    updateSizeValue(personSizeInput, personSizeValue);
    applyPersonTransform(person);
  }

  function loadCompositeImage(src) {
    return new Promise(function (resolve, reject) {
      var image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = function () { resolve(image); };
      image.onerror = reject;
      image.src = src;
    });
  }

  function drawCoverImage(ctx, image, width, height) {
    var sourceRatio = image.naturalWidth / image.naturalHeight;
    var targetRatio = width / height;
    var sx = 0;
    var sy = 0;
    var sw = image.naturalWidth;
    var sh = image.naturalHeight;
    if (sourceRatio > targetRatio) {
      sw = image.naturalHeight * targetRatio;
      sx = (image.naturalWidth - sw) / 2;
    } else {
      sh = image.naturalWidth / targetRatio;
      sy = (image.naturalHeight - sh) / 2;
    }
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);
  }

  async function drawPanoFallback(ctx, width, height) {
    var fallbackImage = await loadCompositeImage(
      'tiles/' + currentSceneId + '/preview.jpg'
    );
    drawCoverImage(ctx, fallbackImage, width, height);
  }

  function forceMarzipanoRender() {
    var viewer = window.marzipanoViewer;
    try {
      if (viewer && typeof viewer.getPitch === 'function' &&
          typeof viewer.getYaw === 'function' &&
          typeof viewer.getHfov === 'function' &&
          typeof viewer.getRenderer === 'function') {
        var renderer = viewer.getRenderer();
        if (renderer && typeof renderer.render === 'function') {
          renderer.render(
            viewer.getPitch() * Math.PI / 180,
            viewer.getYaw() * Math.PI / 180,
            viewer.getHfov() * Math.PI / 180
          );
        }
      }
    } catch (error) {}
    if (!viewer) return;
    try {
      if (typeof viewer.getRenderer === 'function') {
        var renderer = viewer.getRenderer();
        if (renderer && typeof renderer.render === 'function') renderer.render();
      } else if (viewer._renderer && typeof viewer._renderer.render === 'function') {
        viewer._renderer.render();
      } else if (typeof viewer.render === 'function') {
        viewer.render();
      }
    } catch (error) {
      console.warn('Marzipano 即時渲染失敗，使用目前畫布:', error);
    }
  }

  function forceMascotRender() {
    if (typeof window.__renderMascot === 'function' && mascotVisibleNow) {
      window.__renderMascot();
    }
  }

  function isCanvasMostlyBlack(ctx, x, y, width, height) {
    try {
      var sample = ctx.getImageData(x, y, width, height).data;
      var darkPixels = 0;
      var total = 0;
      var step = Math.max(4, Math.floor(sample.length / 2000 / 4) * 4);
      for (var i = 0; i < sample.length; i += step) {
        total++;
        var red = sample[i];
        var green = sample[i + 1];
        var blue = sample[i + 2];
        var alpha = sample[i + 3];
        if (alpha > 8 && red < 12 && green < 12 && blue < 12) darkPixels++;
      }
      return total > 0 && darkPixels / total > .75;
    } catch (error) {
      return false;
    }
  }

  async function compositePhoto() {
    var ctx = compositeCanvas.getContext('2d');
    var width = compositeCanvas.width;
    var height = compositeCanvas.height;
    ctx.clearRect(0, 0, width, height);

    var cameraFrame = document.querySelector('#cameraStage');
    var frameRect = cameraFrame.getBoundingClientRect();

    forceMarzipanoRender();
    forceMascotRender();

    var panoCanvas =
      document.querySelector('.pnlm-render-container canvas') ||
      document.querySelector('#pano canvas');
    try {
      if (panoCanvas) {
        var panoRect = panoCanvas.getBoundingClientRect();
        var pixelScaleX = panoCanvas.width / panoCanvas.clientWidth;
        var pixelScaleY = panoCanvas.height / panoCanvas.clientHeight;
        var sourceX = (frameRect.left - panoRect.left) * pixelScaleX;
        var sourceY = (frameRect.top - panoRect.top) * pixelScaleY;
        var sourceWidth = frameRect.width * pixelScaleX;
        var sourceHeight = frameRect.height * pixelScaleY;
        ctx.drawImage(
          panoCanvas,
          sourceX, sourceY, sourceWidth, sourceHeight,
          0, 0, width, height
        );
      } else {
        await drawPanoFallback(ctx, width, height);
      }
    } catch (error) {
      console.warn('全景圖層匯出失敗，使用備援背景:', error);
      ctx.fillStyle = '#87a8c8';
      ctx.fillRect(0, 0, width, height);
      try {
        await drawPanoFallback(ctx, width, height);
      } catch (fallbackError) {
        console.warn('全景預覽載入失敗:', fallbackError);
      }
    }

    if (mascotVisibleNow) {
      if (mascotCanvas.width > 0 && mascotCanvas.height > 0) {
        ctx.drawImage(mascotCanvas, 0, 0, width, height);
      }
    }

    var sx = width / frameRect.width;
    var sy = height / frameRect.height;
    personLayers.forEach(function(person) {
      if (!person.image || !person.image.complete ||
          !person.image.naturalWidth || !person.image.naturalHeight) {
        return;
      }
      var rect = person.element.getBoundingClientRect();
      var imageScale = Math.min(
        person.element.offsetWidth / person.image.naturalWidth,
        person.element.offsetHeight / person.image.naturalHeight
      ) * person.scale;
      var drawWidth = person.image.naturalWidth * imageScale * sx;
      var drawHeight = person.image.naturalHeight * imageScale * sy;
      var centerX =
        (rect.left + rect.width / 2 - frameRect.left) * sx;
      var centerY =
        (rect.top + rect.height / 2 - frameRect.top) * sy;
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(person.rotation * Math.PI / 180);
      ctx.drawImage(
        person.image,
        -drawWidth / 2,
        -drawHeight / 2,
        drawWidth,
        drawHeight
      );
      ctx.restore();
    });

    if (foregroundCanvas.style.display !== 'none') {
      var frameHeight = height * .18;
      ctx.drawImage(foregroundCanvas, 0, height - frameHeight, width, frameHeight);
    }

    var dataUrl;
    try {
      dataUrl = compositeCanvas.toDataURL('image/png');
    } catch (error) {
      console.warn('PNG 跨域匯出失敗，改用安全備援畫布:', error);
      var fallbackCanvas = document.createElement('canvas');
      fallbackCanvas.width = width;
      fallbackCanvas.height = height;
      var fallbackCtx = fallbackCanvas.getContext('2d');
      fallbackCtx.fillStyle = '#4d7ea8';
      fallbackCtx.fillRect(0, 0, width, height);
      try {
        dataUrl = fallbackCanvas.toDataURL('image/jpeg', .92);
      } catch (fallbackError) {
        dataUrl = compositeCanvas.toDataURL('image/jpeg', .92);
      }
    }
    var sceneName = document.querySelector('#titleBar .sceneName').textContent || currentSceneId;
    var isHalf = modeHalf.classList.contains('active');
    var response = await fetch('/api/save-photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image: dataUrl,
        scene_id: currentSceneId,
        scene_name: sceneName,
        panorama_path: 'tiles/' + currentSceneId + '/preview.jpg',
        capture_mode: isHalf ? 'half' : 'full'
      })
    });
    if (!response.ok) {
      var errorText = await response.text();
      var errorMessage = errorText;
      try {
        var errorPayload = JSON.parse(errorText);
        errorMessage = errorPayload.error || errorText;
      } catch (parseError) {}
      throw new Error(errorMessage || ('HTTP ' + response.status));
    }
    await loadPhotos();
  }

  shutterButton.addEventListener('click', function () {
    shutterButton.disabled = true;
    shutterButton.textContent = '…';
    compositePhoto().catch(function (error) {
      showCustomAlert('照片儲存失敗：' + error.message);
      console.error(error);
    }).finally(function () {
      shutterButton.disabled = false;
      shutterButton.textContent = '●';
    });
  });

  var photoAlbum = document.querySelector('#photoAlbum');
  var photoAlbumToggle = document.querySelector('#photoAlbumToggle');
  photoAlbumToggle.addEventListener('click', function () {
    var collapsed = photoAlbum.classList.toggle('collapsed');
    photoAlbumToggle.textContent = collapsed ? '‹' : '›';
  });

  var photoPreview = document.querySelector('#photoPreview');
  var previewImage = document.querySelector('#previewImage');
  var closePreview = document.querySelector('#closePreview');
  var downloadPhoto = document.querySelector('#downloadPhoto');
  var deletePhoto = document.querySelector('#deletePhoto');
  var previewPhotoId = null;

  function openPhotoPreview(photo) {
    previewPhotoId = photo.photo_id;
    previewImage.src = photo.image_path;
    photoPreview.classList.add('open');
    photoPreview.setAttribute('aria-hidden', 'false');
  }

  closePreview.addEventListener('click', function () {
    photoPreview.classList.remove('open');
    photoPreview.setAttribute('aria-hidden', 'true');
  });
  photoPreview.addEventListener('click', function (event) {
    if (event.target === photoPreview) closePreview.click();
  });

  downloadPhoto.addEventListener('click', function () {
    if (!previewImage.src) return;
    var link = document.createElement('a');
    link.href = previewImage.src;
    link.download = 'travel-photo-' + (previewPhotoId || 'preview') + '.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  });

  deletePhoto.addEventListener('click', async function () {
    if (!previewPhotoId) return;
    var confirmed = await showCustomConfirm('確定要刪除這張照片嗎？');
    if (!confirmed) return;
    try {
      var response = await fetch('/api/photos/' + previewPhotoId, { method: 'DELETE' });
      if (!response.ok) throw new Error('刪除照片失敗');
      closePreview.click();
      await loadPhotos();
    } catch (error) {
      showCustomAlert(error.message);
      console.error(error);
    }
  });

  async function loadPhotos() {
    try {
      var response = await fetch('/api/photos');
      if (!response.ok) throw new Error('無法讀取相簿');
      var photos = await response.json();
      photoGrid.innerHTML = '';
      photos.forEach(function (photo) {
        var image = document.createElement('img');
        image.src = photo.image_path;
        image.alt = '打卡照片 ' + photo.photo_id;
        image.title = photo.created_at;
        image.addEventListener('click', function () {
          openPhotoPreview(photo);
        });
        photoGrid.appendChild(image);
      });
    } catch (error) {
      console.error(error);
    }
  }

  loadPhotos();

  var historyGallery = document.querySelector('#historyGallery');
  var comicWorkshop = document.querySelector('#comicWorkshop');
  var historyGrid = document.querySelector('#historyGrid');
  var comicLibraryGrid = document.querySelector('#comicLibraryGrid');

  function openFullPage(page) {
    historyGallery.classList.toggle('active', page === 'history');
    comicWorkshop.classList.toggle('active', page === 'comic');
    welcomePage.classList.remove('active');
    sceneSelectPage.classList.remove('active');
  }

  document.querySelector('#openHistory').addEventListener('click', async function () {
    openFullPage('history');
    await renderHistoryGallery();
  });
  document.querySelector('#openComicWorkshop').addEventListener('click', function () {
    openFullPage('comic');
    initComicWorkshop();
  });
  document.querySelectorAll('[data-close-page]').forEach(function(button) {
    button.addEventListener('click', function () {
      document.querySelector('#' + button.getAttribute('data-close-page')).classList.remove('active');
      if (button.getAttribute('data-close-page') === 'comicWorkshop') {
        stopAiGuideLoop();
        if (window.speechSynthesis) window.speechSynthesis.cancel();
      }
      welcomePage.classList.add('active');
    });
  });

  var historyLightbox = document.querySelector('#historyLightbox');
  var historyLightboxItem = null;
  document.querySelector('#closeHistoryLightbox').addEventListener('click', function() {
    historyLightbox.classList.remove('open');
    historyLightbox.setAttribute('aria-hidden', 'true');
  });
  historyLightbox.addEventListener('click', function(event) {
    if (event.target === historyLightbox) {
      historyLightbox.classList.remove('open');
      historyLightbox.setAttribute('aria-hidden', 'true');
    }
  });
  async function deleteHistoryItem(item) {
    if (!item) return;
    var confirmed = await showCustomConfirm('確定要刪除這張冒險照片或漫畫嗎？');
    if (!confirmed) return;
    try {
      if (typeof item.photo_id === 'number') {
        var response = await fetch('/api/photos/' + item.photo_id, { method: 'DELETE' });
        if (!response.ok) throw new Error('刪除照片失敗');
      } else {
        var comicMatch = String(item.photo_id).match(/^comic-(\d+)$/);
        if (!comicMatch) throw new Error('無效的漫畫紀錄');
        var response = await fetch('/api/comic/exports/' + comicMatch[1], {
          method: 'DELETE'
        });
        if (!response.ok) throw new Error('刪除漫畫失敗');
      }
      if (window.historyAdventureItems) {
        window.historyAdventureItems = window.historyAdventureItems.filter(function(entry) {
          return entry.photo_id !== item.photo_id;
        });
      }
      await renderHistoryGallery();
      historyLightbox.classList.remove('open');
      historyLightbox.setAttribute('aria-hidden', 'true');
      await showCustomAlert('已從冒險相簿移除。');
    } catch (error) {
      showCustomAlert(error.message);
    }
  }
  document.querySelector('#deleteHistoryLightboxPhoto').addEventListener('click', function() {
    deleteHistoryItem(historyLightboxItem);
  });

  async function renderHistoryGallery() {
    try {
      var photoResponse = await fetch('/api/photos');
      var photos = await photoResponse.json();
      var comicResponse = await fetch('/api/comic/exports');
      var comics = comicResponse.ok ? await comicResponse.json() : [];
      var historyItems = photos.map(function(photo) {
        return {
          photo_id: photo.photo_id,
          image_path: photo.image_path,
          caption: photo.scene_id + ' · ' + photo.created_at
        };
      }).concat(comics.map(function(comic) {
        return {
          photo_id: 'comic-' + comic.comic_export_id,
          image_path: comic.image_path,
          caption: comic.title + ' · ' + comic.created_at
        };
      })).filter(function(item) {
        if (typeof item.photo_id !== 'string') return true;
        var removed = [];
        try {
          removed = JSON.parse(localStorage.getItem('removedComicIds') || '[]');
        } catch (error) {}
        return removed.indexOf(String(item.photo_id)) === -1;
      });
      window.historyAdventureItems = historyItems;
      historyGrid.innerHTML = '';
      historyItems.forEach(function(photo) {
        var card = document.createElement('article');
        card.className = 'historyCard';
        var image = document.createElement('img');
        image.src = photo.image_path;
        image.alt = '冒險照片 ' + photo.photo_id;
        image.addEventListener('click', function() {
          historyLightboxItem = photo;
          document.querySelector('#historyLightboxImage').src = photo.image_path;
          document.querySelector('#historyLightbox').classList.add('open');
          document.querySelector('#historyLightbox').setAttribute('aria-hidden', 'false');
        });
        var caption = document.createElement('span');
        caption.textContent = photo.caption;
        var deleteButton = document.createElement('button');
        deleteButton.type = 'button';
        deleteButton.className = 'historyCardDelete';
        deleteButton.textContent = '刪除';
        deleteButton.addEventListener('click', function(event) {
          event.stopPropagation();
          deleteHistoryItem(photo);
        });
        card.appendChild(image);
        card.appendChild(caption);
        card.appendChild(deleteButton);
        historyGrid.appendChild(card);
      });
    } catch (error) {
      historyGrid.textContent = '歷史相簿載入失敗';
    }
  }

  var comicPage = null;
  var selectedComicCell = null;
  var selectedComicBubble = null;
  var aiPhotoList = [];
  var aiSelectedPhotoIds = [];
  var aiPhotoWall = document.querySelector('#aiPhotoWall');
  var aiSelectionStatus = document.querySelector('#aiSelectionStatus');
  var aiPhotoListLoaded = false;
  var aiPhotoListLoading = false;
  var comicTailCycleButton = document.querySelector('#cycleComicBubbleTail');
  var comicTailPopover = document.querySelector('#comicTailPopover');
  var comicTailSelector = document.querySelector('.tail-selector');
  var comicTailDial = document.querySelector('#comicTailDial');
  var comicTailDialKnob = document.querySelector('#comicTailDialKnob');
  var comicTailNoneButton = document.querySelector('#comicTailNoneButton');
  var currentTailAngle = 0;
  var isDraggingTailDial = false;
  var activeTailDialPointer = null;

  function normalizeTailAngle(angle) {
    var normalized = Number(angle);
    if (!Number.isFinite(normalized)) return 0;
    normalized = ((normalized % 360) + 360) % 360;
    normalized = Math.round(normalized * 10) / 10;
    return normalized >= 360 ? 0 : normalized;
  }

  function updateTailDialKnob(angle) {
    currentTailAngle = normalizeTailAngle(angle);
    var dialSize = comicTailDial.getBoundingClientRect().width || 146;
    var center = dialSize / 2;
    var radius = Math.max(0, center - 22);
    var radians = currentTailAngle * Math.PI / 180;
    comicTailDialKnob.style.left = (center + Math.cos(radians) * radius) + 'px';
    comicTailDialKnob.style.top = (center + Math.sin(radians) * radius) + 'px';
    comicTailDialKnob.setAttribute('aria-valuenow', String(Math.round(currentTailAngle)));
    comicTailDialKnob.setAttribute('aria-valuetext', currentTailAngle.toFixed(1) + ' 度');
    comicTailDialKnob.title = currentTailAngle.toFixed(1) + '°';
  }

  function updateComicTailControl() {
    var tailAngle = selectedComicBubble
      ? selectedComicBubble.dataset.tailAngle || 'none'
      : 'none';
    var isNone = tailAngle === 'none';
    comicTailCycleButton.textContent = isNone
      ? '💬 尖角：無'
      : '💬 尖角：' + Math.round(normalizeTailAngle(tailAngle)) + '°';
    comicTailNoneButton.setAttribute('aria-pressed', isNone ? 'true' : 'false');
    updateTailDialKnob(isNone ? 0 : tailAngle);
  }

  function closeComicTailPopover() {
    comicTailSelector.classList.remove('is-open', 'opens-left', 'opens-below');
    comicTailCycleButton.setAttribute('aria-expanded', 'false');
  }

  function positionComicTailPopover() {
    comicTailSelector.classList.remove('opens-left', 'opens-below');
    var popoverRect = comicTailPopover.getBoundingClientRect();
    var selectorRect = comicTailSelector.getBoundingClientRect();
    var viewportMargin = 8;
    if (popoverRect.right <= window.innerWidth - viewportMargin) return;
    if (selectorRect.left - popoverRect.width - 12 >= viewportMargin) {
      comicTailSelector.classList.add('opens-left');
      return;
    }
    comicTailSelector.classList.add('opens-below');
  }

  function angleFromDialPointer(event) {
    var rect = comicTailDial.getBoundingClientRect();
    var centerX = rect.left + rect.width / 2;
    var centerY = rect.top + rect.height / 2;
    var radians = Math.atan2(event.clientY - centerY, event.clientX - centerX);
    return normalizeTailAngle(radians * 180 / Math.PI);
  }

  function setSelectedBubbleTailAngle(angle) {
    if (!selectedComicBubble) return;
    updateBubbleTailAngle(selectedComicBubble, angle);
  }

  comicTailCycleButton.addEventListener('click', function(event) {
    event.stopPropagation();
    if (comicTailSelector.classList.contains('is-open')) {
      closeComicTailPopover();
      return;
    }
    comicTailSelector.classList.add('is-open');
    comicTailCycleButton.setAttribute('aria-expanded', 'true');
    updateComicTailControl();
    positionComicTailPopover();
  });

  comicTailDial.addEventListener('pointerdown', function(event) {
    if (event.target.closest('.dial-knob, .dial-center-button')) return;
    event.preventDefault();
    setSelectedBubbleTailAngle(angleFromDialPointer(event));
  });

  comicTailDialKnob.addEventListener('pointerdown', function(event) {
    event.preventDefault();
    event.stopPropagation();
    isDraggingTailDial = true;
    activeTailDialPointer = event.pointerId;
    comicTailDialKnob.classList.add('is-dragging');
    if (comicTailDialKnob.setPointerCapture) {
      comicTailDialKnob.setPointerCapture(event.pointerId);
    }
    setSelectedBubbleTailAngle(angleFromDialPointer(event));
  });

  window.addEventListener('pointermove', function(event) {
    if (!isDraggingTailDial || event.pointerId !== activeTailDialPointer) return;
    event.preventDefault();
    setSelectedBubbleTailAngle(angleFromDialPointer(event));
  });

  function stopTailDialDrag(event) {
    if (!isDraggingTailDial || event.pointerId !== activeTailDialPointer) return;
    isDraggingTailDial = false;
    activeTailDialPointer = null;
    comicTailDialKnob.classList.remove('is-dragging');
  }

  window.addEventListener('pointerup', stopTailDialDrag);
  window.addEventListener('pointercancel', stopTailDialDrag);

  comicTailDialKnob.addEventListener('keydown', function(event) {
    var step = event.shiftKey ? 10 : 1;
    var nextAngle = currentTailAngle;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') nextAngle += step;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') nextAngle -= step;
    else if (event.key === 'Home') nextAngle = 0;
    else if (event.key === 'End') nextAngle = 359.9;
    else return;
    event.preventDefault();
    setSelectedBubbleTailAngle(nextAngle);
  });

  comicTailNoneButton.addEventListener('click', function(event) {
    event.stopPropagation();
    setSelectedBubbleTailAngle('none');
  });

  document.addEventListener('click', function(event) {
    if (!comicTailSelector.contains(event.target)) closeComicTailPopover();
  });

  document.addEventListener('keydown', function(event) {
    if (event.key === 'Escape') closeComicTailPopover();
  });

  window.addEventListener('resize', function() {
    if (comicTailSelector.classList.contains('is-open')) {
      positionComicTailPopover();
      updateTailDialKnob(currentTailAngle);
    }
  });

  function getAiPhotoId(photo) {
    return photo.photo_id !== undefined && photo.photo_id !== null
      ? String(photo.photo_id)
      : String(photo.image_path);
  }

  function updateAiPhotoSelection() {
    aiPhotoWall.querySelectorAll('.aiPhotoCard').forEach(function(card, index) {
      var photo = aiPhotoList[index];
      var selectedIndex = photo
        ? aiSelectedPhotoIds.indexOf(getAiPhotoId(photo))
        : -1;
      var selected = selectedIndex !== -1;
      card.classList.toggle('selected', selected);
      card.setAttribute('aria-pressed', selected ? 'true' : 'false');
      card.querySelector('.aiPhotoOrder').textContent =
        selected ? String(selectedIndex + 1) : '';
    });
    aiSelectionStatus.textContent = '已選 ' + aiSelectedPhotoIds.length +
      ' / 4 張（至少 3 張）';
    aiSelectionStatus.classList.toggle(
      'is-valid',
      aiSelectedPhotoIds.length >= 3 && aiSelectedPhotoIds.length <= 4
    );
  }

  function toggleAiPhotoSelection(photo) {
    var photoId = getAiPhotoId(photo);
    var selectedIndex = aiSelectedPhotoIds.indexOf(photoId);
    if (selectedIndex !== -1) {
      aiSelectedPhotoIds.splice(selectedIndex, 1);
    } else if (aiSelectedPhotoIds.length < 4) {
      aiSelectedPhotoIds.push(photoId);
    } else {
      showCustomAlert('最多選擇 4 張照片，點擊已選照片可取消選取。');
      return;
    }
    updateAiPhotoSelection();
  }

  function loadComicPhotoLibrary() {
    if (aiPhotoListLoaded || aiPhotoListLoading) return;
    aiPhotoListLoading = true;
    aiPhotoWall.innerHTML = '';
    var loadingMessage = document.createElement('p');
    loadingMessage.className = 'aiPhotoEmpty';
    loadingMessage.textContent = '正在載入相簿照片…';
    aiPhotoWall.appendChild(loadingMessage);
    fetch('/api/photos').then(function(response) {
      if (!response.ok) throw new Error('無法讀取相簿照片。');
      return response.json();
    }).then(function(photos) {
      aiPhotoListLoading = false;
      aiPhotoListLoaded = true;
      aiPhotoList = Array.isArray(photos) ? photos : [];
      comicLibraryGrid.innerHTML = '';
      aiPhotoWall.innerHTML = '';
      if (!aiPhotoList.length) {
        var emptyMessage = document.createElement('p');
        emptyMessage.className = 'aiPhotoEmpty';
        emptyMessage.textContent = '相簿目前沒有打卡照片，先拍幾張照片再回來編劇吧。';
        aiPhotoWall.appendChild(emptyMessage);
      }
      aiPhotoList.forEach(function(photo) {
        var image = document.createElement('img');
        image.crossOrigin = 'Anonymous';
        image.src = photo.image_path;
        image.draggable = true;
        image.setAttribute('draggable', 'true');
        image.dataset.src = photo.image_path;
        image.addEventListener('dragstart', function(event) {
          event.dataTransfer.setData('text/plain', photo.image_path);
        });
        image.addEventListener('click', function() {
          var target = selectedComicCell || comicPage.querySelector('.comicCell');
          if (!target) return;
          target.style.backgroundImage = 'url("' + photo.image_path + '")';
          target.comicPanelState = target.comicPanelState || {};
          target.comicPanelState.image = photo.image_path;
        });
        comicLibraryGrid.appendChild(image);

        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'aiPhotoCard';
        card.setAttribute('aria-pressed', 'false');
        card.setAttribute('aria-label', '選取打卡照片 ' + photo.photo_id);
        var thumb = document.createElement('img');
        thumb.crossOrigin = 'Anonymous';
        thumb.src = photo.image_path;
        thumb.alt = '';
        var order = document.createElement('span');
        order.className = 'aiPhotoOrder';
        order.setAttribute('aria-hidden', 'true');
        var caption = document.createElement('span');
        caption.className = 'aiPhotoCaption';
        caption.textContent = '打卡照片 ' + photo.photo_id;
        card.appendChild(thumb);
        card.appendChild(order);
        card.appendChild(caption);
        card.addEventListener('click', function() {
          toggleAiPhotoSelection(photo, card);
        });
        aiPhotoWall.appendChild(card);
      });
      updateAiPhotoSelection();
    }).catch(function(error) {
      aiPhotoListLoading = false;
      console.error('AI 編劇相簿載入失敗:', error);
      aiPhotoWall.innerHTML = '';
      var errorMessage = document.createElement('p');
      errorMessage.className = 'aiPhotoEmpty';
      errorMessage.textContent = '目前無法載入相簿照片。確認相簿服務後，返回首頁再重新開啟漫畫工坊即可重試。';
      aiPhotoWall.appendChild(errorMessage);
    });
  }

  function initComicWorkshop() {
    if (comicPage) {
      loadComicPhotoLibrary();
      return;
    }
    comicPage = document.querySelector('#comicPage');
    var bubbleTemplate = document.querySelector('#comicBubbleTemplate');
    loadComicPhotoLibrary();

    for (var i = 0; i < 4; i++) {
      var cell = document.createElement('div');
      cell.className = 'comicCell';
      cell.dataset.index = String(i);
      cell.addEventListener('click', function() {
        selectedComicCell = this;
        selectedComicBubble = this.querySelector('.comic-bubble');
        comicPage.querySelectorAll('.comicCell').forEach(function(item) {
          item.classList.remove('selected');
        });
        this.classList.add('selected');
        updateComicTailControl();
      });
      cell.addEventListener('dragover', function(event) {
        event.preventDefault();
        this.classList.add('dragOver');
      });
      cell.addEventListener('dragleave', function() {
        this.classList.remove('dragOver');
      });
      cell.addEventListener('drop', function(event) {
        event.preventDefault();
        this.classList.remove('dragOver');
        var imagePath = event.dataTransfer.getData('text/plain');
        this.style.backgroundImage = 'url("' + imagePath + '")';
        this.comicPanelState = this.comicPanelState || {};
        this.comicPanelState.image = imagePath;
      });
      var bubble = bubbleTemplate.content.firstElementChild.cloneNode(true);
      cell.appendChild(bubble);
      var sfx = document.createElement('span');
      sfx.className = 'comicSfx';
      sfx.hidden = true;
      cell.appendChild(sfx);
      comicPage.appendChild(cell);
      makeBubbleDraggable(bubble);
      if (i === 0) {
        selectedComicCell = cell;
        selectedComicBubble = bubble;
        cell.classList.add('selected');
        updateComicTailControl();
      }
    }
  }

  function getBubbleTailMargins(tailAngle) {
    if (tailAngle === 'none') return { left: 0, right: 0, top: 0, bottom: 0 };
    var radians = normalizeTailAngle(tailAngle) * Math.PI / 180;
    var directionX = Math.cos(radians);
    var directionY = Math.sin(radians);
    return {
      left: Math.max(0, -directionX * 22),
      right: Math.max(0, directionX * 22),
      top: Math.max(0, -directionY * 22),
      bottom: Math.max(0, directionY * 22)
    };
  }

  function getBubbleTailGeometry(width, height, tailAngle) {
    var inset = Math.min(1, width / 4, height / 4);
    var centerX = width / 2;
    var centerY = height / 2;
    var radians = normalizeTailAngle(tailAngle) * Math.PI / 180;
    var directionX = Math.cos(radians);
    var directionY = Math.sin(radians);
    var halfWidth = Math.max(1, width / 2 - inset);
    var halfHeight = Math.max(1, height / 2 - inset);
    var distanceX = Math.abs(directionX) < 0.000001
      ? Infinity
      : halfWidth / Math.abs(directionX);
    var distanceY = Math.abs(directionY) < 0.000001
      ? Infinity
      : halfHeight / Math.abs(directionY);
    var distance = Math.min(distanceX, distanceY);
    var rootX = centerX + directionX * distance;
    var rootY = centerY + directionY * distance;
    var baseStart;
    var baseEnd;
    var halfBase = 10;
    var isCorner = Number.isFinite(distanceX) &&
      Number.isFinite(distanceY) &&
      Math.abs(distanceX - distanceY) <= 0.5;

    function clamp(value, min, max) {
      return Math.max(min, Math.min(max, value));
    }

    if (isCorner) {
      var cornerX = directionX > 0 ? width - inset : inset;
      var cornerY = directionY > 0 ? height - inset : inset;
      baseStart = {
        x: cornerX,
        y: clamp(cornerY - (directionY > 0 ? halfBase : -halfBase), inset, height - inset)
      };
      baseEnd = {
        x: clamp(cornerX - (directionX > 0 ? halfBase : -halfBase), inset, width - inset),
        y: cornerY
      };
      rootX = cornerX;
      rootY = cornerY;
    } else if (distanceX < distanceY) {
      var sideX = directionX > 0 ? width - inset : inset;
      baseStart = { x: sideX, y: clamp(rootY - halfBase, inset, height - inset) };
      baseEnd = { x: sideX, y: clamp(rootY + halfBase, inset, height - inset) };
      rootX = sideX;
    } else {
      var sideY = directionY > 0 ? height - inset : inset;
      baseStart = { x: clamp(rootX - halfBase, inset, width - inset), y: sideY };
      baseEnd = { x: clamp(rootX + halfBase, inset, width - inset), y: sideY };
      rootY = sideY;
    }

    return {
      baseStart: baseStart,
      tip: { x: rootX + directionX * 20, y: rootY + directionY * 20 },
      baseEnd: baseEnd
    };
  }

  function getBubbleTailMaskPoints(geometry, tailAngle) {
    var radians = normalizeTailAngle(tailAngle) * Math.PI / 180;
    var inwardX = -Math.cos(radians) * 5;
    var inwardY = -Math.sin(radians) * 5;
    return [
      geometry.baseStart,
      geometry.tip,
      geometry.baseEnd,
      { x: geometry.baseEnd.x + inwardX, y: geometry.baseEnd.y + inwardY },
      { x: geometry.baseStart.x + inwardX, y: geometry.baseStart.y + inwardY }
    ];
  }

  function renderBubbleTail(element) {
    var svg = element.querySelector('.bubble-tail-svg');
    if (!svg) return;

    var group = svg.querySelector('.bubble-tail-group');
    if (!group) {
      group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      group.setAttribute('class', 'bubble-tail-group');
      svg.querySelectorAll('path').forEach(function(path) {
        path.remove();
      });
      var mask = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      mask.setAttribute('class', 'bubble-tail-mask');
      var outline = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      outline.setAttribute('class', 'bubble-tail-outline');
      group.appendChild(mask);
      group.appendChild(outline);
      svg.appendChild(group);
    }

    var width = element.offsetWidth;
    var height = element.offsetHeight;
    var borderLeft = parseFloat(window.getComputedStyle(element).borderLeftWidth) || 0;
    var borderTop = parseFloat(window.getComputedStyle(element).borderTopWidth) || 0;
    var borderRight = parseFloat(window.getComputedStyle(element).borderRightWidth) || 0;
    var borderBottom = parseFloat(window.getComputedStyle(element).borderBottomWidth) || 0;
    var viewWidth = Math.max(1, width - borderLeft - borderRight);
    var viewHeight = Math.max(1, height - borderTop - borderBottom);
    svg.setAttribute('viewBox', '0 0 ' + viewWidth + ' ' + viewHeight);
    svg.setAttribute('preserveAspectRatio', 'none');
    group.setAttribute('transform', 'translate(' + -borderLeft + ' ' + -borderTop + ')');
    if (element.dataset.tailAngle === 'none') {
      group.querySelector('.bubble-tail-mask').removeAttribute('points');
      group.querySelector('.bubble-tail-outline').removeAttribute('points');
      return;
    }

    var geometry = getBubbleTailGeometry(width, height, element.dataset.tailAngle);
    var maskPoints = getBubbleTailMaskPoints(geometry, element.dataset.tailAngle);
    group.querySelector('.bubble-tail-mask').setAttribute('points',
      maskPoints.map(function(point) { return point.x + ',' + point.y; }).join(' ')
    );
    group.querySelector('.bubble-tail-outline').setAttribute('points', [
      geometry.baseStart,
      geometry.tip,
      geometry.baseEnd
    ].map(function(point) { return point.x + ',' + point.y; }).join(' '));
  }

  function updateBubbleTailAngle(element, tailAngle) {
    var normalizedAngle = tailAngle === 'none'
      ? 'none'
      : String(normalizeTailAngle(tailAngle));
    element.dataset.tailAngle = normalizedAngle;
    if (element.comicBubbleState) {
      element.comicBubbleState.tailAngle = normalizedAngle === 'none'
        ? 'none'
        : Number(normalizedAngle);
    }

    var container = element.parentElement;
    var margins = getBubbleTailMargins(normalizedAngle);
    if (container && element.offsetHeight) {
      var maxLeft = Math.max(margins.left,
        container.clientWidth - element.offsetWidth - margins.right);
      var maxTop = Math.max(margins.top,
        container.clientHeight - element.offsetHeight - margins.bottom);
      var left = Math.max(margins.left, Math.min(maxLeft, element.offsetLeft));
      var top = Math.max(margins.top, Math.min(maxTop, element.offsetTop));
      element.style.left = left + 'px';
      element.style.top = top + 'px';
      if (element.comicBubbleState) {
        element.comicBubbleState.x = left;
        element.comicBubbleState.y = top;
        element.comicBubbleState.width = element.offsetWidth;
        element.comicBubbleState.height = element.offsetHeight;
      }
    }
    renderBubbleTail(element);
    if (element === selectedComicBubble) updateComicTailControl();
  }

  function makeBubbleDraggable(element) {
    var input = element.querySelector('.bubble-text');
    var container = element.parentElement;
    var state = element.comicBubbleState = {
      x: 12,
      y: 12,
      width: 155,
      height: 48,
      tailAngle: 'none',
      text: input ? input.innerText : ''
    };
    if (container && container.clientWidth > 0) {
      state.width = Math.min(state.width, container.clientWidth);
    }
    var visualLeft = container
      ? Math.max(0, container.clientWidth / 2 - state.width / 2)
      : state.x;
    var visualTop = container ? container.clientHeight / 2 - state.height / 2 : state.y;
    state.x = visualLeft;
    state.y = visualTop;
    element.style.left = state.x + 'px';
    element.style.top = state.y + 'px';
    element.style.width = state.width + 'px';
    element.style.height = state.height + 'px';
    element.style.transform = 'none';
    updateBubbleTailAngle(element, 'none');

    if (input) {
      input.addEventListener('input', function() {
        state.text = input.innerText;
      });
    }
    var dragging = false;
    var resizing = false;
    var lastX = 0;
    var lastY = 0;
    var startWidth = 0;
    var startHeight = 0;
    var startLeft = 0;
    var startTop = 0;
    element.addEventListener('pointerdown', function(event) {
      selectedComicBubble = element;
      selectedComicCell = element.parentElement;
      comicPage.querySelectorAll('.comicCell').forEach(function(cell) {
        cell.classList.toggle('selected', cell === selectedComicCell);
      });
      updateComicTailControl();
      if (event.target.closest('.bubble-text')) return;
      container = element.parentElement;
      if (event.target.classList.contains('resize-handle')) {
        event.preventDefault();
        event.stopPropagation();
        resizing = true;
        var rect = element.getBoundingClientRect();
        startWidth = rect.width;
        startHeight = rect.height;
        startLeft = element.offsetLeft;
        startTop = element.offsetTop;
        lastX = event.clientX;
        lastY = event.clientY;
        return;
      }
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
    });
    window.addEventListener('pointermove', function(event) {
      if (resizing) {
        var newWidth = Math.max(80, startWidth + event.clientX - lastX);
        var newHeight = Math.max(40, startHeight + event.clientY - lastY);
        var margins = getBubbleTailMargins(state.tailAngle);
        newWidth = Math.min(newWidth,
          container.clientWidth - startLeft - margins.right);
        newHeight = Math.min(newHeight,
          container.clientHeight - startTop - margins.bottom);
        element.style.width = newWidth + 'px';
        element.style.height = newHeight + 'px';
        element.style.left = startLeft + 'px';
        element.style.top = startTop + 'px';
        renderBubbleTail(element);
        state.width = element.offsetWidth;
        state.height = element.offsetHeight;
        state.x = startLeft;
        state.y = startTop;
        return;
      }
      if (!dragging) return;
      state.x += event.clientX - lastX;
      state.y += event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      var parent = element.parentElement;
      var tailMargins = getBubbleTailMargins(state.tailAngle);
      state.x = Math.max(tailMargins.left, Math.min(
        parent.clientWidth - element.offsetWidth - tailMargins.right,
        state.x
      ));
      state.y = Math.max(tailMargins.top, Math.min(
        parent.clientHeight - element.offsetHeight - tailMargins.bottom,
        state.y
      ));
      element.style.left = state.x + 'px';
      element.style.top = state.y + 'px';
      element.style.transform = 'none';
    });
    window.addEventListener('pointerup', function() {
      dragging = false;
      resizing = false;
    });

    if (window.ResizeObserver) {
      var observer = new ResizeObserver(function() {
        state.width = element.offsetWidth;
        state.height = element.offsetHeight;
        state.x = element.offsetLeft;
        state.y = element.offsetTop;
        renderBubbleTail(element);
      });
      observer.observe(element);
    }
  }

  var aiWelcomeShown = false;
  var aiWelcomeLine =
    '嗨！我是奇幻編劇班森，快在左邊挑 3 到 4 張照片，我幫你寫成超酷的漫畫！';
  var aiWelcomeSpeechPending = false;
  var aiWelcomeSpeechFallbackListener = null;
  var aiCurrentBensonLine = '';
  var aiGenerationBusy = false;
  var bensonChatBusy = false;
  var bensonChatHistory = [];
  var geminiModelCache = {
    apiKey: '',
    models: null,
    promise: null
  };
  var aiVoiceEnabled = true;
  var aiTypewriterTimer = null;
  var aiGuideState = {
    initialized: false,
    failed: false,
    initPromise: null,
    renderer: null,
    scene: null,
    camera: null,
    root: null,
    mixer: null,
    clock: null,
    resizeObserver: null,
    frameId: 0,
    yaw: 0,
    pitch: 0,
    baseY: 0,
    fitRadius: 1.1,
    bounceUntil: 0,
    nodUntil: 0,
    pointer: null
  };

  function clearGeminiModelCache() {
    geminiModelCache = {
      apiKey: '',
      models: null,
      promise: null
    };
  }

  function updateAiTaskControls() {
    var generateButton = document.querySelector('#generateComicAI');
    var chatInput = document.querySelector('#bensonChatInput');
    var chatSend = document.querySelector('#bensonChatSend');
    var chatStatus = document.querySelector('#bensonChatStatus');
    if (!generateButton || !chatInput || !chatSend || !chatStatus) return;

    generateButton.disabled = aiGenerationBusy || bensonChatBusy;
    if (aiGenerationBusy || bensonChatBusy) {
      generateButton.setAttribute('aria-busy', 'true');
    } else {
      generateButton.removeAttribute('aria-busy');
    }
    generateButton.querySelector('span:last-child').textContent =
      aiGenerationBusy
        ? '班森施法中…'
        : bensonChatBusy
          ? '班森回覆中…'
          : '開始 AI 奇幻編劇';

    chatInput.disabled = aiGenerationBusy || bensonChatBusy;
    chatSend.disabled = aiGenerationBusy || bensonChatBusy;
    if (aiGenerationBusy) {
      chatInput.placeholder = '班森正在專心編寫劇本中...';
      chatStatus.textContent = '班森正在專心編寫劇本中...';
    } else if (bensonChatBusy) {
      chatInput.placeholder = '班森正在轉動腦筋思考中...';
      chatStatus.textContent = '班森正在轉動腦筋思考中...';
    } else {
      chatInput.placeholder = '和班森聊聊你的故事靈感...';
      if (chatStatus.textContent === '班森正在專心編寫劇本中...' ||
          chatStatus.textContent === '班森正在轉動腦筋思考中...' ||
          chatStatus.textContent.indexOf('伺服器有點塞車') === 0 ||
          chatStatus.textContent.indexOf('伺服器仍忙碌') === 0 ||
          chatStatus.textContent.indexOf('目前模型不支援') === 0) {
        chatStatus.textContent = '使用已儲存的 API Key 與班森對話。';
      }
    }
  }

  function setBensonLine(message, shouldSpeak) {
    message = String(message);
    aiCurrentBensonLine = message;
    var caption = document.querySelector('#bensonCaption');
    if (aiTypewriterTimer) {
      window.clearInterval(aiTypewriterTimer);
      aiTypewriterTimer = null;
    }
    caption.textContent = '';
    var characters = Array.from(String(message));
    var characterIndex = 0;
    aiTypewriterTimer = window.setInterval(function() {
      caption.textContent += characters[characterIndex] || '';
      characterIndex += 1;
      if (characterIndex >= characters.length) {
        window.clearInterval(aiTypewriterTimer);
        aiTypewriterTimer = null;
      }
    }, 28);

    if (!shouldSpeak && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    if (shouldSpeak && aiVoiceEnabled && window.speechSynthesis &&
        typeof window.SpeechSynthesisUtterance === 'function') {
      window.speechSynthesis.cancel();
      var utterance = new window.SpeechSynthesisUtterance(message);
      utterance.lang = 'zh-TW';
      utterance.rate = 1;
      utterance.onstart = function() {
        if (message === aiWelcomeLine) {
          aiWelcomeSpeechPending = false;
          if (aiWelcomeSpeechFallbackListener) {
            document.removeEventListener(
              'pointerdown',
              aiWelcomeSpeechFallbackListener,
              true
            );
            aiWelcomeSpeechFallbackListener = null;
          }
        }
      };
      window.speechSynthesis.speak(utterance);
    }
  }

  function bindWelcomeSpeechFallback() {
    if (aiWelcomeSpeechFallbackListener) return;
    aiWelcomeSpeechFallbackListener = function(event) {
      document.removeEventListener(
        'pointerdown',
        aiWelcomeSpeechFallbackListener,
        true
      );
      aiWelcomeSpeechFallbackListener = null;
      if (!aiWelcomeSpeechPending) return;
      aiWelcomeSpeechPending = false;
      if (event.target === guideCanvas ||
          (guideCanvas && guideCanvas.contains(event.target))) {
        return;
      }
      setBensonLine(aiWelcomeLine, true);
    };
    document.addEventListener(
      'pointerdown',
      aiWelcomeSpeechFallbackListener,
      true
    );
  }

  function updateAILock() {
    var title = document.querySelector('#aiAccessTitle');
    var message = document.querySelector('#aiAccessMessage');
    var banner = document.querySelector('#aiLock');
    if (activeApiKey) {
      title.textContent = 'AI 編劇已就緒';
      message.textContent = '生成時才會將所選照片送至你設定的 AI 服務。';
      banner.dataset.state = 'ready';
    } else {
      title.textContent = 'AI 編劇需要 API Key';
      message.textContent = '可先挑選照片；生成時設定自己的 Gemini / Vertex AI / OpenAI Key。';
      banner.dataset.state = 'locked';
    }
  }

  document.querySelectorAll('.workshopTab').forEach(function(tab) {
    tab.addEventListener('click', function() {
      document.querySelectorAll('.workshopTab').forEach(function(item) {
        item.classList.remove('active');
      });
      tab.classList.add('active');
      var ai = tab.dataset.tab === 'ai';
      document.querySelector('#freeComicMode').classList.toggle('active', !ai);
      document.querySelector('#aiComicMode').classList.toggle('active', ai);
      updateAILock();
      if (ai) {
        if (!aiWelcomeShown) {
          aiWelcomeShown = true;
          aiWelcomeSpeechPending = aiVoiceEnabled &&
            !!window.speechSynthesis &&
            typeof window.SpeechSynthesisUtterance === 'function';
          if (aiWelcomeSpeechPending) bindWelcomeSpeechFallback();
          setBensonLine(aiWelcomeLine, true);
        }
        window.requestAnimationFrame(function() {
          initializeAiGuide();
        });
      } else {
        stopAiGuideLoop();
        window.requestAnimationFrame(function() {
          if (!comicPage) return;
          comicPage.querySelectorAll('.comicCell').forEach(function(cell) {
            var bubble = cell.querySelector('.comic-bubble');
            var state = bubble && bubble.comicBubbleState;
            if (state && state.safeLayoutPending) {
              positionAiGeneratedBubble(
                bubble,
                state.safeZone,
                state.tailDirection,
                state.text
              );
            }
          });
        });
      }
    });
  });

  updateAILock();

  document.querySelector('#bensonVoiceToggle').addEventListener('click', function() {
    aiVoiceEnabled = !aiVoiceEnabled;
    var button = document.querySelector('#bensonVoiceToggle');
    button.textContent = aiVoiceEnabled ? '🔊' : '🔇';
    button.setAttribute('aria-pressed', aiVoiceEnabled ? 'true' : 'false');
    button.setAttribute(
      'aria-label',
      aiVoiceEnabled ? '關閉班森語音' : '開啟班森語音'
    );
    if (!aiVoiceEnabled && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  });

  document.querySelectorAll('[data-ai-theme]').forEach(function(button) {
    button.addEventListener('click', function() {
      document.querySelector('#aiTheme').value = button.dataset.aiTheme;
      document.querySelectorAll('[data-ai-theme]').forEach(function(tag) {
        tag.classList.toggle('active', tag === button);
      });
    });
  });

  document.querySelector('#aiTheme').addEventListener('input', function() {
    var theme = this.value.trim();
    document.querySelectorAll('[data-ai-theme]').forEach(function(tag) {
      tag.classList.toggle('active', tag.dataset.aiTheme === theme);
    });
  });

  document.querySelector('#aiOpenManual').addEventListener('click', function() {
    document.querySelector('.workshopTab[data-tab="free"]').click();
  });

  function resizeAiGuide() {
    if (!aiGuideState.renderer || !aiGuideState.camera) return;
    var rect = document.querySelector('#aiGuideCanvas').getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    var pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    aiGuideState.renderer.setPixelRatio(pixelRatio);
    aiGuideState.renderer.setSize(rect.width, rect.height, false);
    aiGuideState.camera.aspect = rect.width / rect.height;
    aiGuideState.camera.updateProjectionMatrix();
    var halfVerticalFov = aiGuideState.camera.fov * Math.PI / 360;
    var halfHorizontalFov = Math.atan(
      Math.tan(halfVerticalFov) * aiGuideState.camera.aspect
    );
    var limitingHalfFov = Math.min(halfVerticalFov, halfHorizontalFov);
    var cameraDistance = aiGuideState.fitRadius /
      Math.max(Math.sin(limitingHalfFov), .01) * 1.12;
    var cameraTargetY = -aiGuideState.fitRadius * .22;
    aiGuideState.camera.position.set(0, cameraTargetY, cameraDistance);
    aiGuideState.camera.lookAt(0, cameraTargetY, 0);
    aiGuideState.renderer.render(aiGuideState.scene, aiGuideState.camera);
  }

  function createBensonFallback(THREE) {
    var group = new THREE.Group();
    var bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0x7158c8,
      roughness: .48,
      metalness: .05
    });
    var faceMaterial = new THREE.MeshStandardMaterial({
      color: 0xffd5a5,
      roughness: .6
    });
    var whiteMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff });
    var darkMaterial = new THREE.MeshStandardMaterial({ color: 0x20243c });
    var body = new THREE.Mesh(new THREE.SphereGeometry(.48, 24, 18), bodyMaterial);
    body.scale.set(.84, 1.15, .7);
    body.position.y = -.25;
    var head = new THREE.Mesh(new THREE.SphereGeometry(.43, 24, 18), faceMaterial);
    head.position.y = .48;
    var hat = new THREE.Mesh(
      new THREE.ConeGeometry(.52, .72, 7),
      new THREE.MeshStandardMaterial({ color: 0x44318a, roughness: .45 })
    );
    hat.position.y = 1.02;
    var hatBand = new THREE.Mesh(
      new THREE.TorusGeometry(.36, .055, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: .5 })
    );
    hatBand.position.y = .8;
    hatBand.rotation.x = Math.PI / 2;
    group.add(body, head, hat, hatBand);
    [-1, 1].forEach(function(side) {
      var eye = new THREE.Mesh(new THREE.SphereGeometry(.09, 12, 12), whiteMaterial);
      eye.position.set(side * .15, .53, .36);
      var pupil = new THREE.Mesh(new THREE.SphereGeometry(.042, 10, 10), darkMaterial);
      pupil.position.set(side * .15, .53, .44);
      group.add(eye, pupil);
    });
    return group;
  }

  async function initializeAiGuide() {
    if (aiGuideState.initialized) {
      resizeAiGuide();
      startAiGuideLoop();
      return;
    }
    if (aiGuideState.failed) return;
    if (aiGuideState.initPromise) return aiGuideState.initPromise;

    aiGuideState.initPromise = (async function() {
      var canvas = document.querySelector('#aiGuideCanvas');
      try {
        var THREE = await import('https://esm.sh/three@0.160.0');
        var loaderModule = await import(
          'https://esm.sh/three@0.160.0/examples/jsm/loaders/GLTFLoader.js'
        );
        var renderer = new THREE.WebGLRenderer({
          canvas: canvas,
          alpha: true,
          antialias: true
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setClearColor(0x000000, 0);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        var scene = new THREE.Scene();
        var camera = new THREE.PerspectiveCamera(32, 1, .1, 100);
        camera.position.set(0, 0, 5);
        scene.add(new THREE.HemisphereLight(0xe0e7ff, 0x312e81, 2.4));
        var keyLight = new THREE.DirectionalLight(0xffedcc, 2.8);
        keyLight.position.set(3, 5, 4);
        scene.add(keyLight);
        var rimLight = new THREE.PointLight(0x818cf8, 1.8, 12);
        rimLight.position.set(-3, 1, -2);
        scene.add(rimLight);

        aiGuideState.renderer = renderer;
        aiGuideState.scene = scene;
        aiGuideState.camera = camera;
        aiGuideState.clock = new THREE.Clock();

        var loader = new loaderModule.GLTFLoader();
        var modelUrl = new URL('班森.blender.glb', document.baseURI).href;
        var root;
        try {
          var gltf = await loader.loadAsync(modelUrl);
          root = gltf.scene;
          if (gltf.animations && gltf.animations.length) {
            aiGuideState.mixer = new THREE.AnimationMixer(root);
            gltf.animations.forEach(function(clip) {
              aiGuideState.mixer.clipAction(clip).play();
            });
          }
          document.querySelector('#aiGuideLoadStatus').textContent =
            '班森已就位，拖曳模型可以轉動視角。';
        } catch (modelError) {
          console.warn('班森模型載入失敗，改用內建 3D 嚮導:', modelError);
          root = createBensonFallback(THREE);
          document.querySelector('#aiGuideLoadStatus').textContent =
            '模型檔暫時無法載入，已切換為備援嚮導。';
        }

        root.updateMatrixWorld(true);
        var bounds = new THREE.Box3().setFromObject(root);
        var size = new THREE.Vector3();
        var center = new THREE.Vector3();
        bounds.getSize(size);
        bounds.getCenter(center);
        var maxDimension = Math.max(size.x, size.y, size.z, .1);
        var modelScale = 2.15 / maxDimension;
        root.position.sub(center);
        root.scale.setScalar(modelScale);
        root.updateMatrixWorld(true);
        aiGuideState.fitRadius = size.length() * modelScale / 2;
        aiGuideState.baseY = root.position.y;
        aiGuideState.root = root;
        scene.add(root);
        aiGuideState.initialized = true;
        document.querySelector('#aiGuideFallback').style.display = 'none';

        if (window.ResizeObserver) {
          aiGuideState.resizeObserver = new window.ResizeObserver(resizeAiGuide);
          aiGuideState.resizeObserver.observe(document.querySelector('.aiGuideStage'));
        }
        resizeAiGuide();
        startAiGuideLoop();
      } catch (error) {
        aiGuideState.failed = true;
        document.querySelector('#aiGuideFallback').style.display = 'grid';
        document.querySelector('#aiGuideLoadStatus').textContent =
          '目前無法載入 3D 引擎，班森仍可用語音提供提示。';
        console.error('AI 編劇 3D 嚮導初始化失敗:', error);
      }
    })();
    return aiGuideState.initPromise;
  }

  function startAiGuideLoop() {
    if (!aiGuideState.renderer || aiGuideState.frameId) return;
    function renderFrame() {
      aiGuideState.frameId = 0;
      var active = comicWorkshop.classList.contains('active') &&
        document.querySelector('#aiComicMode').classList.contains('active');
      if (!active) return;

      var now = performance.now();
      var delta = aiGuideState.clock ? aiGuideState.clock.getDelta() : 0;
      if (aiGuideState.mixer) aiGuideState.mixer.update(delta);
      if (aiGuideState.root) {
        aiGuideState.root.rotation.y = aiGuideState.yaw;
        var nod = now < aiGuideState.nodUntil
          ? Math.sin((aiGuideState.nodUntil - now) / 650 * Math.PI) * .12
          : 0;
        aiGuideState.root.rotation.x = aiGuideState.pitch + nod;
        var bounce = now < aiGuideState.bounceUntil
          ? Math.sin((1 - (aiGuideState.bounceUntil - now) / 650) * Math.PI) * .16
          : 0;
        aiGuideState.root.position.y = aiGuideState.baseY + bounce;
      }
      aiGuideState.renderer.render(aiGuideState.scene, aiGuideState.camera);
      aiGuideState.frameId = window.requestAnimationFrame(renderFrame);
    }
    aiGuideState.frameId = window.requestAnimationFrame(renderFrame);
  }

  function stopAiGuideLoop() {
    if (aiGuideState.frameId) {
      window.cancelAnimationFrame(aiGuideState.frameId);
      aiGuideState.frameId = 0;
    }
  }

  function animateBenson() {
    var now = performance.now();
    aiGuideState.bounceUntil = now + 650;
    aiGuideState.nodUntil = now + 500;
    startAiGuideLoop();
  }

  function speakBensonTip() {
    var tips = [
      '點照片就能決定漫畫的出場順序喔！',
      '記得挑三到四張照片，故事才有起承轉合！',
      activeApiKey
        ? '主題標籤可以幫我抓住故事的氣氛！'
        : '還沒設定 API Key 嗎？點右上角齒輪，取得金鑰後就能開始！'
    ].filter(function(line) {
      return line !== aiCurrentBensonLine;
    });
    setBensonLine(
      tips[Math.floor(Math.random() * tips.length)] ||
        '點照片就能決定漫畫的出場順序喔！',
      true
    );
    animateBenson();
  }

  var guideCanvas = document.querySelector('#aiGuideCanvas');
  guideCanvas.addEventListener('pointerdown', function(event) {
    if (event.button !== undefined && event.button !== 0) return;
    aiGuideState.pointer = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      moved: false
    };
    if (guideCanvas.setPointerCapture) {
      guideCanvas.setPointerCapture(event.pointerId);
    }
  });
  guideCanvas.addEventListener('pointermove', function(event) {
    var pointer = aiGuideState.pointer;
    if (!pointer || pointer.id !== event.pointerId) return;
    var totalX = event.clientX - pointer.startX;
    var totalY = event.clientY - pointer.startY;
    if (Math.sqrt(totalX * totalX + totalY * totalY) >= 5) {
      pointer.moved = true;
    }
    if (!pointer.moved) return;
    aiGuideState.yaw += (event.clientX - pointer.lastX) * .012;
    aiGuideState.pitch = Math.max(-.55, Math.min(
      .55,
      aiGuideState.pitch + (event.clientY - pointer.lastY) * .009
    ));
    pointer.lastX = event.clientX;
    pointer.lastY = event.clientY;
  });
  function finishGuidePointer(event) {
    var pointer = aiGuideState.pointer;
    if (!pointer || pointer.id !== event.pointerId) return;
    aiGuideState.pointer = null;
    if (!pointer.moved) speakBensonTip();
    if (guideCanvas.hasPointerCapture &&
        guideCanvas.hasPointerCapture(event.pointerId)) {
      guideCanvas.releasePointerCapture(event.pointerId);
    }
  }
  guideCanvas.addEventListener('pointerup', finishGuidePointer);
  guideCanvas.addEventListener('pointercancel', function() {
    aiGuideState.pointer = null;
  });
  window.addEventListener('resize', resizeAiGuide);

  function loadAiImage(source) {
    return new Promise(function(resolve, reject) {
      var image = new Image();
      image.crossOrigin = 'Anonymous';
      image.onload = function() { resolve(image); };
      image.onerror = function() {
        reject(new Error('有照片無法讀取，請確認相簿圖片仍可開啟。'));
      };
      image.src = source;
    });
  }

  function compressAiImage(image) {
    var width = image.naturalWidth || image.width;
    var height = image.naturalHeight || image.height;
    if (!width || !height) throw new Error('照片尺寸無效，無法送交 AI 分析。');
    var scale = Math.min(1, 512 / width);
    var canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    var context = canvas.getContext('2d');
    if (!context) throw new Error('無法建立照片壓縮畫布。');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', .7).split(',')[1];
  }

  function createComicFilterImage(image) {
    var sourceWidth = image.naturalWidth || image.width;
    var sourceHeight = image.naturalHeight || image.height;
    var scale = Math.min(1, 1200 / Math.max(sourceWidth, sourceHeight));
    var width = Math.max(1, Math.round(sourceWidth * scale));
    var height = Math.max(1, Math.round(sourceHeight * scale));
    var sourceCanvas = document.createElement('canvas');
    sourceCanvas.width = width;
    sourceCanvas.height = height;
    var sourceContext = sourceCanvas.getContext('2d', { willReadFrequently: true });
    if (!sourceContext) throw new Error('無法建立漫畫濾鏡畫布。');
    sourceContext.imageSmoothingEnabled = true;
    sourceContext.imageSmoothingQuality = 'high';
    sourceContext.drawImage(image, 0, 0, width, height);
    var imageData = sourceContext.getImageData(0, 0, width, height);
    var pixels = imageData.data;
    var gray = new Float32Array(width * height);

    for (var index = 0, pixel = 0; index < pixels.length; index += 4, pixel += 1) {
      var red = pixels[index];
      var green = pixels[index + 1];
      var blue = pixels[index + 2];
      gray[pixel] = red * .299 + green * .587 + blue * .114;
      var luminance = gray[pixel];
      var contrastRed = (luminance + (red - luminance) * 1.12 - 128) * 1.12 + 128;
      var contrastGreen = (luminance + (green - luminance) * 1.12 - 128) * 1.12 + 128;
      var contrastBlue = (luminance + (blue - luminance) * 1.12 - 128) * 1.12 + 128;
      pixels[index] = Math.max(0, Math.min(255, Math.round(contrastRed / 32) * 32));
      pixels[index + 1] = Math.max(0, Math.min(255, Math.round(contrastGreen / 32) * 32));
      pixels[index + 2] = Math.max(0, Math.min(255, Math.round(contrastBlue / 32) * 32));
    }

    for (var y = 0; y < height - 1; y += 1) {
      for (var x = 0; x < width - 1; x += 1) {
        var pixelIndex = y * width + x;
        var edge = Math.abs(gray[pixelIndex] - gray[pixelIndex + 1]) +
          Math.abs(gray[pixelIndex] - gray[pixelIndex + width]);
        if (edge > 48) {
          var colorIndex = pixelIndex * 4;
          pixels[colorIndex] = Math.round(pixels[colorIndex] * .28);
          pixels[colorIndex + 1] = Math.round(pixels[colorIndex + 1] * .28);
          pixels[colorIndex + 2] = Math.round(pixels[colorIndex + 2] * .28);
        }
      }
    }

    var outputCanvas = document.createElement('canvas');
    outputCanvas.width = width;
    outputCanvas.height = height;
    var outputContext = outputCanvas.getContext('2d');
    if (!outputContext) throw new Error('無法完成漫畫濾鏡繪製。');
    outputContext.putImageData(imageData, 0, 0);
    return outputCanvas.toDataURL('image/png');
  }

  function makeAiStoryPrompt(theme, photoCount) {
    return [
      '你是台灣幽默四格漫畫編劇。請依照依序提供的 ' + photoCount +
        ' 張旅遊打卡照片，觀察景點特色、人物動作與畫面氣氛，寫出繁體中文、自然有趣且有起承轉合的四格漫畫。',
      '本次主題關鍵字：「' + theme + '」。',
      '必須恰好輸出 4 格，panelIndex 為 0、1、2、3。dialogue 每格 15 個中文字以內；tailDirection 只能是 left、right、none；sfx 可短暫有趣，也可為空字串。',
      '觀察每張照片中人物與人臉的位置，讓對話框避開主體，safeZone 必須回傳 top-left 或 top-right。',
      '只回傳純 JSON，不要 Markdown 或額外說明，格式如下：',
      '{"title":"10字以內標題","panels":[{"panelIndex":0,"dialogue":"台詞","tailDirection":"left","safeZone":"top-left","sfx":"哇賽！"},{"panelIndex":1,"dialogue":"台詞","tailDirection":"right","safeZone":"top-right","sfx":"閃亮✨"},{"panelIndex":2,"dialogue":"台詞","tailDirection":"none","safeZone":"top-left","sfx":"咻！"},{"panelIndex":3,"dialogue":"台詞","tailDirection":"left","safeZone":"top-right","sfx":"打卡成功"}]}'
    ].join('\n');
  }

  function getFriendlyHttpErrorMessage(status) {
    if (status === 400) return 'API Key 格式或請求內容有誤，請檢查設定後再試。';
    if (status === 401 || status === 403) {
      return 'API Key 無效或權限不足，請檢查金鑰。';
    }
    if (status === 404) return '目前 AI 模型端點不存在或無法使用，請稍後再試。';
    if (status === 429) return '免費額度請求過於頻繁，請稍候再試。';
    if (status === 503) return 'Google AI 伺服器目前大塞車，請稍後再試一次。';
    return 'AI 服務暫時無法回應，請稍後再試。';
  }

  function getFriendlyGenerationError(error) {
    if (error && typeof error.status === 'number') {
      return getFriendlyHttpErrorMessage(error.status);
    }
    var message = error && error.message ? String(error.message) : '';
    if (/failed to fetch|networkerror|load failed|network request failed/i.test(message)) {
      return '網路連線異常，請檢查網路狀態。';
    }
    if (/securityerror/i.test(message)) {
      return '照片讀取權限不足，請改用相簿內或允許跨網域讀取的圖片。';
    }
    if (/[\u4e00-\u9fff]/.test(message)) return message;
    return 'AI 生成時發生非預期錯誤，請稍後再試。';
  }

  async function logAiResponseFailure(response) {
    var responseText = await response.clone().text();
    console.error(
      'AI 服務請求失敗，HTTP ' + response.status + ':',
      responseText
    );
  }

  async function readAiResponse(response) {
    var responseText = await response.text();
    if (!response.ok) {
      console.error(
        'AI 服務請求失敗，HTTP ' + response.status + ':',
        responseText
      );
      var apiError = new Error(getFriendlyHttpErrorMessage(response.status));
      apiError.status = response.status;
      throw apiError;
    }
    try {
      return JSON.parse(responseText);
    } catch (error) {
      throw new Error('AI 服務回傳的內容無法解析，請稍後再試。');
    }
  }

  function getGeminiResponseText(data) {
    var candidate = data.candidates && data.candidates[0];
    var parts = candidate && candidate.content && candidate.content.parts;
    var text = parts
      ? parts.map(function(part) { return part.text || ''; }).join('')
      : '';
    if (!text) throw new Error('Gemini 沒有回傳劇本內容，請重試。');
    return text;
  }

  function getGeminiModelPriority(modelName) {
    if (/flash-lite/i.test(modelName)) return 0;
    if (/flash/i.test(modelName)) return 1;
    return 2;
  }

  function getGeminiModels(apiKey) {
    apiKey = String(apiKey || '').trim();
    if (geminiModelCache.apiKey === apiKey) {
      if (geminiModelCache.models) {
        return Promise.resolve(geminiModelCache.models);
      }
      if (geminiModelCache.promise) return geminiModelCache.promise;
    }

    var cacheEntry = {
      apiKey: apiKey,
      models: null,
      promise: null
    };
    geminiModelCache = cacheEntry;
    cacheEntry.promise = (async function() {
      var discoveredModels = [];
      var pageToken = '';
      var seenPageTokens = [];
      try {
        for (var pageIndex = 0; pageIndex < 50; pageIndex += 1) {
          var query = new URLSearchParams();
          query.set('pageSize', '1000');
          query.set('key', apiKey);
          if (pageToken) query.set('pageToken', pageToken);
          var listUrl = [
            'https:/',
            'generativelanguage' + '.googleapis.com',
            'v1beta',
            'models?' + query.toString()
          ].join('/');
          var response = await fetch(listUrl);
          var data = await readAiResponse(response);
          if (Array.isArray(data.models)) {
            data.models.forEach(function(model) {
              if (!model ||
                  !Array.isArray(model.supportedGenerationMethods) ||
                  model.supportedGenerationMethods.indexOf('generateContent') === -1) {
                return;
              }
              var name = String(model.name || '')
                .replace(/^models\//, '')
                .trim();
              var lowerName = name.toLowerCase();
              if (!name || lowerName.indexOf('gemini') === -1 ||
                  /embedding|imagen|veo|tts|aqa/.test(lowerName) ||
                  discoveredModels.indexOf(name) !== -1) {
                return;
              }
              discoveredModels.push(name);
            });
          }

          var nextPageToken = String(data.nextPageToken || '');
          if (!nextPageToken || seenPageTokens.indexOf(nextPageToken) !== -1) {
            break;
          }
          seenPageTokens.push(nextPageToken);
          pageToken = nextPageToken;
        }
      } catch (error) {
        console.warn('無法取得 Gemini 模型清單，改用通用候補模型。', error);
      }

      discoveredModels.sort(function(left, right) {
        var priorityDifference =
          getGeminiModelPriority(left) - getGeminiModelPriority(right);
        return priorityDifference || left.localeCompare(right);
      });
      var models = discoveredModels.length
        ? discoveredModels
        : ['gemini-2.5-flash'];
      cacheEntry.models = models;
      cacheEntry.promise = null;
      return models;
    })();
    return cacheEntry.promise;
  }

  async function requestGeminiContent(apiKey, requestBody, onStatus) {
    var models = await getGeminiModels(apiKey);
    var body = JSON.stringify(requestBody);
    var lastError = null;

    function reportStatus(message) {
      if (typeof onStatus === 'function') onStatus(message);
    }

    function makeHttpError(status) {
      var error = new Error(getFriendlyHttpErrorMessage(status));
      error.status = status;
      return error;
    }

    for (var modelIndex = 0; modelIndex < models.length; modelIndex += 1) {
      var modelName = String(models[modelIndex]).replace(/^models\//, '');
      var aiStudioUrl = [
        'https:/',
        'generativelanguage' + '.googleapis.com',
        'v1beta',
        'models',
        `${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`
      ].join('/');
      var vertexUrl = [
        'https:/',
        'aiplatform' + '.googleapis.com',
        'v1',
        'publishers',
        'google',
        'models',
        `${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`
      ].join('/');

      for (var attempt = 0; attempt < 2; attempt += 1) {
        var requestOptions = {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: body
        };
        var response;
        if (apiKey.indexOf('AQ.') === 0) {
          response = await fetch(vertexUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey
            },
            body: body
          });
          if ([400, 401, 403].indexOf(response.status) !== -1) {
            await logAiResponseFailure(response);
            response = await fetch(aiStudioUrl, requestOptions);
          }
        } else {
          response = await fetch(aiStudioUrl, requestOptions);
        }

        if (response.status === 404) {
          await logAiResponseFailure(response);
          lastError = makeHttpError(response.status);
          if (modelIndex < models.length - 1) {
            reportStatus('目前模型不支援此功能，班森正在切換下一個模型...');
          }
          break;
        }

        if (response.status === 429 || response.status === 503) {
          await logAiResponseFailure(response);
          lastError = makeHttpError(response.status);
          if (attempt === 0) {
            reportStatus('伺服器有點塞車，班森正在稍候重試...');
            await new Promise(function(resolve) {
              window.setTimeout(resolve, 1500);
            });
            continue;
          }
          if (modelIndex < models.length - 1) {
            reportStatus('伺服器仍忙碌，班森正在切換下一個模型...');
          }
          break;
        }

        return await readAiResponse(response);
      }
    }

    if (lastError) throw lastError;
    throw new Error('目前找不到可用的 Gemini 對話模型，請稍後再試。');
  }

  async function requestAiStory(apiKey, theme, compressedPhotos) {
    apiKey = String(apiKey || '').trim();
    var prompt = makeAiStoryPrompt(theme, compressedPhotos.length);
    if (apiKey.indexOf('AIza') === 0 || apiKey.indexOf('AQ.') === 0) {
      var geminiParts = [{ text: prompt }];
      compressedPhotos.forEach(function(photo) {
        geminiParts.push({
          inline_data: {
            mime_type: 'image/jpeg',
            data: photo
          }
        });
      });
      var geminiRequestBody = {
        contents: [{ parts: geminiParts }],
        generationConfig: {
          temperature: .75,
          responseMimeType: 'application/json'
        }
      };
      var geminiData = await requestGeminiContent(
        apiKey,
        geminiRequestBody,
        function(message) {
          document.querySelector('#aiGenerationStatus').textContent = message;
          setBensonLine(message, false);
        }
      );
      return getGeminiResponseText(geminiData);
    }

    if (apiKey.indexOf('sk-') === 0) {
      var messageContent = [{
        type: 'text',
        text: prompt
      }];
      compressedPhotos.forEach(function(photo) {
        messageContent.push({
          type: 'image_url',
          image_url: { url: 'data:image/jpeg;base64,' + photo }
        });
      });
      var openAiResponse = await fetch(
        'https://api.openai.com/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + apiKey
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            response_format: { type: 'json_object' },
            messages: [{ role: 'user', content: messageContent }],
            temperature: .75
          })
        }
      );
      var openAiData = await readAiResponse(openAiResponse);
      var choices = openAiData.choices || [];
      var content = choices[0] && choices[0].message
        ? choices[0].message.content
        : '';
      if (Array.isArray(content)) {
        content = content.map(function(item) { return item.text || ''; }).join('');
      }
      if (!content) throw new Error('OpenAI 沒有回傳劇本內容，請重試。');
      return content;
    }

    throw new Error('目前支援 AIza / AQ. 開頭的 Gemini Key，或 sk- 開頭的 OpenAI 相容 Key。');
  }

  var bensonChatSystemPrompt =
    '你是「AI 奇幻編劇班森」，個性幽默風趣、充滿奇幻想像力。請用繁體中文，以簡短生動的口吻回答使用者的問題或幫他發想漫畫點子，回答控制在 50 個中文字以內。';

  function normalizeBensonReply(text) {
    var reply = String(text || '').trim();
    return Array.from(reply).slice(0, 50).join('') ||
      '我們一起把這個靈感變成精彩冒險吧！';
  }

  async function requestBensonReply(apiKey, history, onStatus) {
    apiKey = String(apiKey || '').trim();
    if (apiKey.indexOf('AIza') === 0 || apiKey.indexOf('AQ.') === 0) {
      var geminiHistory = history.map(function(message) {
        return {
          role: message.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: message.content }]
        };
      });
      var geminiData = await requestGeminiContent(
        apiKey,
        {
          systemInstruction: {
            parts: [{ text: bensonChatSystemPrompt }]
          },
          contents: geminiHistory,
          generationConfig: { temperature: .85 }
        },
        onStatus
      );
      return normalizeBensonReply(getGeminiResponseText(geminiData));
    }

    if (apiKey.indexOf('sk-') === 0) {
      var messages = [{
        role: 'system',
        content: bensonChatSystemPrompt
      }].concat(history);
      for (var attempt = 0; attempt < 2; attempt += 1) {
        var response = await fetch(
          'https://api.openai.com/v1/chat/completions',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': 'Bearer ' + apiKey
            },
            body: JSON.stringify({
              model: 'gpt-4o-mini',
              messages: messages,
              temperature: .85
            })
          }
        );
        if ((response.status === 429 || response.status === 503) &&
            attempt === 0) {
          await logAiResponseFailure(response);
          if (typeof onStatus === 'function') {
            onStatus('伺服器有點塞車，班森正在稍候重試...');
          }
          await new Promise(function(resolve) {
            window.setTimeout(resolve, 1500);
          });
          continue;
        }
        var openAiData = await readAiResponse(response);
        var choices = openAiData.choices || [];
        var content = choices[0] && choices[0].message
          ? choices[0].message.content
          : '';
        if (Array.isArray(content)) {
          content = content.map(function(item) { return item.text || ''; }).join('');
        }
        if (!content) throw new Error('班森暫時沒有回覆，請再傳送一次。');
        return normalizeBensonReply(content);
      }
    }

    throw new Error('目前支援 AIza / AQ. 開頭的 Gemini Key，或 sk- 開頭的 OpenAI 相容 Key。');
  }

  async function sendBensonChat() {
    if (aiGenerationBusy || bensonChatBusy) return;
    var input = document.querySelector('#bensonChatInput');
    var status = document.querySelector('#bensonChatStatus');
    var userMessage = input.value.trim();
    if (!userMessage) {
      input.focus();
      return;
    }

    var apiKey = String(activeApiKey || '').trim();
    if (!apiKey || !isValidApiKey(apiKey)) {
      status.textContent = '請先在 API 設定中儲存有效的 API Key。';
      setBensonLine('請先點右上角齒輪儲存 API Key，我才能和你聊聊喔！', true);
      openApiSettingsPanel();
      return;
    }

    var requestHistory = bensonChatHistory.slice(-10).concat([{
      role: 'user',
      content: userMessage
    }]);
    bensonChatBusy = true;
    updateAiTaskControls();
    setBensonLine('班森正在轉動腦筋思考中...', false);

    try {
      var reply = await requestBensonReply(
        apiKey,
        requestHistory,
        function(message) {
          status.textContent = message;
          setBensonLine(message, false);
        }
      );
      bensonChatHistory.push(
        { role: 'user', content: userMessage },
        { role: 'assistant', content: reply }
      );
      if (bensonChatHistory.length > 12) {
        bensonChatHistory = bensonChatHistory.slice(-12);
      }
      input.value = '';
      status.textContent = '班森已回覆。';
      setBensonLine(reply, true);
    } catch (error) {
      console.error('班森聊天室連線失敗:', error);
      var message = getFriendlyGenerationError(error);
      status.textContent = '對話失敗：' + message;
      setBensonLine(message, true);
    } finally {
      bensonChatBusy = false;
      updateAiTaskControls();
    }
  }

  document.querySelector('#bensonChatForm').addEventListener('submit', function(event) {
    event.preventDefault();
    sendBensonChat();
  });
  document.querySelector('#bensonChatInput').addEventListener('keydown', function(event) {
    if (event.key !== 'Enter') return;
    if (event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    sendBensonChat();
  });
  updateAiTaskControls();

  function parseAiStory(text) {
    var jsonText = String(text || '').trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '');
    var result;
    try {
      result = JSON.parse(jsonText);
    } catch (error) {
      throw new Error('AI 劇本格式無法解析，請再生成一次。');
    }
    if (!result || !Array.isArray(result.panels)) {
      throw new Error('AI 劇本缺少四格內容，請再生成一次。');
    }
    var normalizedPanels = new Array(4);
    result.panels.forEach(function(panel, index) {
      if (!panel) return;
      var panelIndex = Number.isInteger(Number(panel.panelIndex))
        ? Number(panel.panelIndex)
        : index;
      if (panelIndex < 0 || panelIndex > 3) return;
      var tailDirection = String(panel.tailDirection || 'none').toLowerCase();
      if (tailDirection !== 'left' && tailDirection !== 'right' &&
          tailDirection !== 'none') {
        tailDirection = 'none';
      }
      var safeZone = String(panel.safeZone || 'top-left').toLowerCase();
      if (safeZone !== 'top-left' && safeZone !== 'top-right') {
        safeZone = 'top-left';
      }
      normalizedPanels[panelIndex] = {
        panelIndex: panelIndex,
        dialogue: String(panel.dialogue || '').trim(),
        tailDirection: tailDirection,
        safeZone: safeZone,
        sfx: String(panel.sfx || '').trim()
      };
    });
    if (normalizedPanels.some(function(panel) {
      return !panel || !panel.dialogue;
    })) {
      throw new Error('AI 劇本未完整提供四格對白，請再生成一次。');
    }
    return {
      title: String(result.title || '奇幻打卡冒險').slice(0, 40),
      panels: normalizedPanels
    };
  }

  function isExternalHttpImageSource(source) {
    try {
      var url = new URL(source, document.baseURI);
      return /^https?:$/.test(url.protocol) &&
        url.origin !== window.location.origin;
    } catch (error) {
      return false;
    }
  }

  function positionAiGeneratedBubble(element, safeZone, tailDirection, dialogue) {
    var cell = element.parentElement;
    var state = element.comicBubbleState;
    safeZone = safeZone === 'top-right' ? 'top-right' : 'top-left';

    if (!cell) return;
    var cellWidth = cell.clientWidth;
    var cellHeight = cell.clientHeight;
    state.safeZone = safeZone;
    state.tailDirection = tailDirection;
    state.text = dialogue;

    if (!cellWidth || !cellHeight) {
      element.style.width = '55%';
      element.style.maxWidth = '55%';
      element.style.boxSizing = 'border-box';
      element.style.height = '28%';
      element.style.left = safeZone === 'top-right' ? '37%' : '8%';
      element.style.top = '8%';
      element.style.fontSize = '13px';
      state.safeLayoutPending = true;
    } else {
      var safeMarginX = Math.max(8, cellWidth * .08);
      var safeMarginY = Math.max(8, cellHeight * .08);
      var bubbleWidth = Math.min(cellWidth * .55, cellWidth - safeMarginX * 2);
      var fontSize = Math.max(10, Math.min(15, bubbleWidth / 11));
      var charsPerLine = Math.max(
        1,
        Math.floor((bubbleWidth - 24) / (fontSize * 1.05))
      );
      var lineCount = Math.max(
        1,
        Math.ceil(Array.from(dialogue).length / charsPerLine)
      );
      var desiredHeight = lineCount * fontSize * 1.25 + 16;
      var availableHeight = Math.max(40, cellHeight - safeMarginY * 2);
      var bubbleHeight = Math.max(
        40,
        Math.min(desiredHeight, cellHeight * .42, availableHeight)
      );
      var left = safeZone === 'top-right'
        ? cellWidth - safeMarginX - bubbleWidth
        : safeMarginX;

      element.style.width = bubbleWidth + 'px';
      element.style.maxWidth = '55%';
      element.style.boxSizing = 'border-box';
      element.style.height = bubbleHeight + 'px';
      element.style.left = left + 'px';
      element.style.top = safeMarginY + 'px';
      element.style.fontSize = fontSize + 'px';
      state.safeLayoutPending = false;
    }

    var tailAngle = tailDirection === 'left'
      ? 180
      : tailDirection === 'right'
        ? 0
        : 'none';
    updateBubbleTailAngle(element, tailAngle);
    state.text = dialogue;
    state.safeZone = safeZone;
    state.tailDirection = tailDirection;
    state.width = element.offsetWidth || state.width;
    state.height = element.offsetHeight || state.height;
    state.x = element.offsetLeft || state.x;
    state.y = element.offsetTop || state.y;
  }

  function applyAiStoryToComic(story, imageSources, photoSources) {
    var cells = comicPage.querySelectorAll('.comicCell');
    if (cells.length !== 4) {
      throw new Error('手排漫畫版型尚未準備完成，請重新開啟漫畫工坊。');
    }
    comicPage.dataset.title = story.title;
    for (var index = 0; index < cells.length; index += 1) {
      var cell = cells[index];
      var panel = story.panels[index];
      var imageSource = imageSources[index];
      cell.style.backgroundImage = 'url(' + JSON.stringify(imageSource) + ')';
      cell.dataset.comicSfx = panel.sfx;
      var sfx = cell.querySelector('.comicSfx');
      if (sfx) {
        sfx.textContent = panel.sfx;
        sfx.hidden = !panel.sfx;
      }
      var bubble = cell.querySelector('.comic-bubble');
      var bubbleText = bubble.querySelector('.bubble-text');
      bubbleText.textContent = panel.dialogue;
      var tailAngle = panel.tailDirection === 'left'
        ? 180
        : panel.tailDirection === 'right'
          ? 0
          : 'none';
      positionAiGeneratedBubble(
        bubble,
        panel.safeZone,
        panel.tailDirection,
        panel.dialogue
      );
      cell.comicPanelState = {
        image: imageSource,
        sourceImage: photoSources[index],
        dialogue: panel.dialogue,
        tailDirection: panel.tailDirection,
        safeZone: panel.safeZone,
        tailAngle: tailAngle,
        sfx: panel.sfx
      };
    }
  }

  async function generateAIComic() {
    if (aiGenerationBusy || bensonChatBusy) return;
    if (aiSelectedPhotoIds.length < 3 || aiSelectedPhotoIds.length > 4) {
      document.querySelector('#aiGenerationStatus').textContent =
        '請先從照片牆選擇 3 到 4 張照片。';
      setBensonLine('請先從照片牆選擇 3 到 4 張冒險照片。', false);
      showCustomAlert('請先選擇 3 到 4 張打卡照片。');
      return;
    }
    var apiKey = String(activeApiKey || '').trim();
    if (apiKey && !isValidApiKey(apiKey)) {
      setBensonLine('請重新確認 API Key 格式，再讓我開始施法喔！', true);
      openApiSettingsPanel();
      return;
    }
    if (!apiKey) {
      setBensonLine('請先點右上角齒輪輸入 API Key，再讓我開始施法喔！', true);
      openApiSettingsPanel();
      return;
    }

    var status = document.querySelector('#aiGenerationStatus');
    var theme = document.querySelector('#aiTheme').value.trim() || '奇幻旅遊冒險';
    var selectedPhotos = aiSelectedPhotoIds.map(function(photoId) {
      return aiPhotoList.find(function(photo) {
        return getAiPhotoId(photo) === photoId;
      });
    }).filter(Boolean);
    if (selectedPhotos.length !== aiSelectedPhotoIds.length) {
      aiSelectedPhotoIds = [];
      updateAiPhotoSelection();
      showCustomAlert('部分選取照片已不在相簿中，請重新選取。');
      return;
    }
    var selectedSources = selectedPhotos.map(function(photo) {
      return photo.image_path;
    });
    var panelSources = selectedSources.slice();
    while (panelSources.length < 4) {
      panelSources.push(selectedSources[selectedSources.length - 1]);
    }
    aiGenerationBusy = true;
    updateAiTaskControls();
    status.textContent = '正在施法解析你的冒險照片...';
    status.classList.add('is-loading');
    setBensonLine('正在施法解析你的冒險照片...', false);

    try {
      var originalImages = await Promise.all(panelSources.map(loadAiImage));
      var imageSources = originalImages.map(createComicFilterImage);
      var compressedPhotos = await Promise.all(
        originalImages.slice(0, selectedSources.length).map(function(image) {
          return compressAiImage(image);
        })
      );
      var responseText = await requestAiStory(
        apiKey,
        theme,
        compressedPhotos
      );
      var story = parseAiStory(responseText);
      var sourceImages = panelSources;
      applyAiStoryToComic(story, imageSources, sourceImages);
      document.querySelector('#aiOpenManual').hidden = false;
      status.textContent = '已完成「' + story.title + '」，成品已送入手排漫畫。';
      setBensonLine('劇本完成！快看看我們的傑作！', true);
    } catch (error) {
      console.error('AI 奇幻漫畫生成失敗:', error);
      var message = getFriendlyGenerationError(error);
      status.textContent = '生成失敗：' + message;
      setBensonLine(message, true);
      await showCustomAlert('AI 漫畫生成失敗：' + message);
    } finally {
      aiGenerationBusy = false;
      updateAiTaskControls();
      status.classList.remove('is-loading');
    }
  }
  document.querySelector('#generateComicAI').addEventListener('click', generateAIComic);

  function drawWrappedText(context, text, x, centerY, maxWidth, lineHeight) {
    var paragraphs = String(text || '').split('\n');
    var lines = [];
    paragraphs.forEach(function(paragraph) {
      var words = paragraph.split('');
      var line = '';
      words.forEach(function(character) {
        var test = line + character;
        if (context.measureText(test).width > maxWidth && line) {
          lines.push(line);
          line = character;
        } else {
          line = test;
        }
      });
      if (line) lines.push(line);
    });
    var firstY = centerY - Math.max(0, lines.length - 1) * lineHeight / 2;
    lines.forEach(function(line, index) {
      context.fillText(line, x, firstY + index * lineHeight);
    });
  }

  function drawComicBubble(context, x, y, width, height, tailAngle, scaleX, scaleY) {
    var localWidth = width / scaleX;
    var localHeight = height / scaleY;
    context.save();
    context.translate(x, y);
    context.scale(scaleX, scaleY);
    context.fillStyle = '#fff';
    context.strokeStyle = '#222';
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(0, 0, localWidth, localHeight, 14);
    context.fill();
    context.stroke();

    if (tailAngle !== 'none') {
      var geometry = getBubbleTailGeometry(localWidth, localHeight, tailAngle);
      var maskPoints = getBubbleTailMaskPoints(geometry, tailAngle);
      context.beginPath();
      context.moveTo(maskPoints[0].x, maskPoints[0].y);
      for (var i = 1; i < maskPoints.length; i++) {
        context.lineTo(maskPoints[i].x, maskPoints[i].y);
      }
      context.closePath();
      context.fillStyle = '#fff';
      context.fill();

      context.beginPath();
      context.moveTo(geometry.baseStart.x, geometry.baseStart.y);
      context.lineTo(geometry.tip.x, geometry.tip.y);
      context.lineTo(geometry.baseEnd.x, geometry.baseEnd.y);
      context.strokeStyle = '#222';
      context.lineWidth = 2;
      context.stroke();
    }
    context.restore();
  }

  async function createComicExportCanvas() {
    if (!comicPage) throw new Error('請先開啟手排漫畫編輯區。');
    var cells = Array.prototype.slice.call(comicPage.querySelectorAll('.comicCell'));
    if (cells.length !== 4) throw new Error('四格漫畫尚未準備完成，請重新開啟編輯區。');

    var cellImages = await Promise.all(cells.map(function(cell) {
      var background = cell.style.backgroundImage;
      var match = background.match(/^url\(["']?(.*?)["']?\)$/);
      if (!match) return null;
      return loadCompositeImage(match[1]).catch(function(error) {
        if (isExternalHttpImageSource(match[1])) {
          var externalImageError = new Error(
            '外部圖片受網站跨域保護或無法載入，無法直接匯出成圖檔，請改用本機上傳照片。'
          );
          externalImageError.name = 'SecurityError';
          throw externalImageError;
        }
        if (error instanceof Event) {
          throw new Error('漫畫照片無法載入，請確認圖片網址與跨網域存取權限。');
        }
        throw error;
      });
    }));

    var originalTransform = comicPage.style.transform;
    var originalTransition = comicPage.style.transition;
    if (getComputedStyle(comicPage).transform !== 'none') {
      comicPage.style.transition = 'none';
      comicPage.style.transform = 'none';
      await new Promise(function(resolve) {
        requestAnimationFrame(resolve);
      });
    }

    var previousSelectedCell = selectedComicCell;
    var previousSelectedBubble = selectedComicBubble;
    var activeElement = document.activeElement;
    var selectedCells = cells.map(function(cell) {
      return cell.classList.contains('selected');
    });
    try {
      cells.forEach(function(cell) {
        cell.classList.remove('selected', 'dragOver');
      });
      if (comicPage.contains(activeElement) && typeof activeElement.blur === 'function') {
        activeElement.blur();
      }
      selectedComicCell = null;
      selectedComicBubble = null;
      updateComicTailControl();

      var pageRect = comicPage.getBoundingClientRect();
      var pageWidth = pageRect.width;
      var pageHeight = pageRect.height;
      if (!pageWidth || !pageHeight) throw new Error('漫畫編輯區目前不可見，請先切回手排漫畫。');

      var canvas = document.createElement('canvas');
      canvas.width = Math.round(pageWidth * 2);
      canvas.height = Math.round(pageHeight * 2);
      var ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('無法建立漫畫圖片畫布，請改用支援 Canvas 的瀏覽器。');
      ctx.scale(canvas.width / pageWidth, canvas.height / pageHeight);

      var pageStyle = getComputedStyle(comicPage);
      var pageBorderTop = parseFloat(pageStyle.borderTopWidth) || 0;
      var pageBorderRight = parseFloat(pageStyle.borderRightWidth) || 0;
      var pageBorderBottom = parseFloat(pageStyle.borderBottomWidth) || 0;
      var pageBorderLeft = parseFloat(pageStyle.borderLeftWidth) || 0;
      var pageRadius = parseFloat(pageStyle.borderTopLeftRadius) || 0;
      ctx.fillStyle = pageStyle.borderTopColor;
      ctx.beginPath();
      ctx.roundRect(0, 0, pageWidth, pageHeight, pageRadius);
      ctx.fill();
      ctx.fillStyle = pageStyle.backgroundColor;
      ctx.beginPath();
      ctx.roundRect(
        pageBorderLeft,
        pageBorderTop,
        pageWidth - pageBorderLeft - pageBorderRight,
        pageHeight - pageBorderTop - pageBorderBottom,
        Math.max(0, pageRadius - Math.max(pageBorderLeft, pageBorderTop))
      );
      ctx.fill();

      for (var i = 0; i < cells.length; i++) {
        var cell = cells[i];
        var cellRect = cell.getBoundingClientRect();
        var x = cellRect.left - pageRect.left;
        var y = cellRect.top - pageRect.top;
        var cellStyle = getComputedStyle(cell);
        var borderTop = parseFloat(cellStyle.borderTopWidth) || 0;
        var borderRight = parseFloat(cellStyle.borderRightWidth) || 0;
        var borderBottom = parseFloat(cellStyle.borderBottomWidth) || 0;
        var borderLeft = parseFloat(cellStyle.borderLeftWidth) || 0;
        var borderWidth = Math.max(borderTop, borderRight, borderBottom, borderLeft);

        ctx.fillStyle = cellStyle.backgroundColor;
        ctx.fillRect(x, y, cellRect.width, cellRect.height);
        if (cellImages[i]) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(x + borderLeft, y + borderTop,
            cellRect.width - borderLeft - borderRight,
            cellRect.height - borderTop - borderBottom);
          ctx.clip();
          ctx.translate(x + borderLeft, y + borderTop);
          drawCoverImage(
            ctx,
            cellImages[i],
            cellRect.width - borderLeft - borderRight,
            cellRect.height - borderTop - borderBottom
          );
          ctx.restore();
        }
        ctx.strokeStyle = cellStyle.borderTopColor;
        ctx.lineWidth = borderWidth;
        ctx.strokeRect(
          x + borderWidth / 2,
          y + borderWidth / 2,
          cellRect.width - borderWidth,
          cellRect.height - borderWidth
        );

        var bubble = cell.querySelector('.comic-bubble');
        var input = bubble.querySelector('.bubble-text');
        var bubbleRect = bubble.getBoundingClientRect();
        var bubbleX = bubbleRect.left - cellRect.left;
        var bubbleY = bubbleRect.top - cellRect.top;
        var bubbleWidth = bubbleRect.width;
        var bubbleHeight = bubbleRect.height;
        var bubbleState = bubble.comicBubbleState || {};
        bubbleState.x = bubble.offsetLeft;
        bubbleState.y = bubble.offsetTop;
        bubbleState.width = bubble.offsetWidth;
        bubbleState.height = bubble.offsetHeight;
        bubbleState.text = input.innerText;
        bubbleState.tailAngle = bubble.dataset.tailAngle || 'none';

        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, cellRect.width, cellRect.height);
        ctx.clip();
        drawComicBubble(
          ctx,
          x + bubbleX,
          y + bubbleY,
          bubbleWidth,
          bubbleHeight,
          bubbleState.tailAngle,
          1,
          1
        );
        var textStyle = getComputedStyle(input);
        var fontSize = parseFloat(textStyle.fontSize) || 13;
        var lineHeight = parseFloat(textStyle.lineHeight) || fontSize * 1.25;
        ctx.fillStyle = textStyle.color;
        ctx.font = textStyle.font ||
          (textStyle.fontWeight + ' ' + fontSize + 'px ' + textStyle.fontFamily);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        drawWrappedText(
          ctx,
          bubbleState.text,
          x + bubbleX + 14,
          y + bubbleY + bubbleHeight / 2,
          Math.max(1, bubbleWidth - 28),
          lineHeight
        );
        var comicSfx = cell.dataset.comicSfx || '';
        if (comicSfx) {
          ctx.font = '900 11px sans-serif';
          var maxSfxWidth = Math.max(40, cellRect.width * .72 - 18);
          var sfxText = comicSfx;
          while (sfxText.length > 1 && ctx.measureText(sfxText).width > maxSfxWidth) {
            sfxText = sfxText.slice(0, -1);
          }
          if (sfxText !== comicSfx) sfxText += '…';
          var badgeWidth = Math.min(
            cellRect.width * .72,
            ctx.measureText(sfxText).width + 18
          );
          var badgeHeight = 24;
          var badgeX = x + cellRect.width - badgeWidth - 9;
          var badgeY = y + cellRect.height - badgeHeight - 8;
          ctx.fillStyle = 'rgba(15,23,42,.88)';
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(badgeX, badgeY, badgeWidth, badgeHeight, 12);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fde68a';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(sfxText, badgeX + badgeWidth / 2, badgeY + badgeHeight / 2);
        }
        ctx.restore();
      }
      return canvas;
    } finally {
      cells.forEach(function(cell, index) {
        cell.classList.toggle('selected', selectedCells[index]);
      });
      selectedComicCell = previousSelectedCell;
      selectedComicBubble = previousSelectedBubble;
      updateComicTailControl();
      if (activeElement && comicPage.contains(activeElement) &&
          typeof activeElement.focus === 'function') {
        activeElement.focus({ preventScroll: true });
      }
      comicPage.style.transform = originalTransform;
      comicPage.style.transition = originalTransition;
    }
  }

  function canvasToBlob(canvas) {
    return new Promise(function(resolve, reject) {
      if (typeof canvas.toBlob !== 'function') {
        reject(new Error('目前瀏覽器不支援 PNG 下載，請更新瀏覽器後重試。'));
        return;
      }
      canvas.toBlob(function(blob) {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('漫畫圖片產生失敗，請稍後再試。'));
        }
      }, 'image/png');
    });
  }

  async function exportComic(download) {
    var canvas = await createComicExportCanvas();
    if (download) {
      var blob = await canvasToBlob(canvas);
      var imageUrl = URL.createObjectURL(blob);
      var link = null;
      try {
        link = document.createElement('a');
        link.href = imageUrl;
        link.download = '手排漫畫_' + Date.now() + '.png';
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
      } finally {
        if (link.parentNode) link.parentNode.removeChild(link);
        window.setTimeout(function() {
          URL.revokeObjectURL(imageUrl);
        }, 60000);
      }
      await showCustomAlert('📥 漫畫圖片已開始下載！');
      return;
    }

    var dataUrl = canvas.toDataURL('image/png');
    var comicTitle = comicPage.dataset.title || '奇幻漫畫';
    var response = await fetch('/api/comic/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: dataUrl, title: comicTitle })
    });
    if (!response.ok) throw new Error('漫畫儲存失敗');
    await showCustomAlert('漫畫已成功儲存進歷史冒險！');
  }
  var exportComicButton = document.querySelector('#exportComic');
  exportComicButton.addEventListener('click', async function() {
    if (exportComicButton.disabled) return;
    exportComicButton.disabled = true;
    exportComicButton.setAttribute('aria-busy', 'true');
    try {
      await exportComic(true);
    } catch (error) {
      var message = error && error.name === 'SecurityError'
        ? '⚠️ 外部圖片受網站跨域保護限制，無法直接匯出成圖檔，請改用本機上傳照片。'
        : error && error.message
          ? error.message
          : '漫畫圖片下載失敗，請稍後再試。';
      await showCustomAlert(message);
    } finally {
      exportComicButton.disabled = false;
      exportComicButton.removeAttribute('aria-busy');
    }
  });
  document.querySelector('#saveComicHistory').addEventListener('click', function() {
    exportComic(false).catch(function(error) {
      showCustomAlert(error.message);
    });
  });
  document.querySelector('#clearComicImages').addEventListener('click', async function() {
    var confirmed = await showCustomConfirm('確定清空目前四格漫畫中的所有圖片嗎？');
    if (!confirmed) return;
    comicPage.querySelectorAll('.comicCell').forEach(function(cell) {
      cell.style.backgroundImage = '';
      if (cell.comicPanelState) cell.comicPanelState.image = '';
    });
  });
  document.querySelector('#resetComicBubbles').addEventListener('click', async function() {
    var confirmed = await showCustomConfirm('確定將所有聊天框恢復預設位置與文字嗎？');
    if (!confirmed) return;
    comicPage.querySelectorAll('.comic-bubble').forEach(function(bubble) {
      var input = bubble.querySelector('.bubble-text');
      var state = bubble.comicBubbleState;
      if (state) {
        state.x = 12;
        state.y = 12;
        state.width = 155;
        state.height = 48;
        state.tailAngle = 'none';
        state.text = '';
      }
      bubble.style.left = '12px';
      bubble.style.top = '12px';
      bubble.style.width = '155px';
      bubble.style.height = '48px';
      bubble.style.transform = 'none';
      updateBubbleTailAngle(bubble, 'none');
      if (input) {
        input.textContent = '';
      }
    });
  });

  var guidePage = 0;
  var guidePages = [
    {
      title: '選景與 360 漫遊',
      text: '點擊開始冒險挑選想去的景點，拖曳畫面即可 360 度環顧四周，尋找最棒的打卡角度。'
    },
    {
      title: '去背合拍與吉祥物',
      text: '開啟相機後上傳個人照片即可自動去背，還能召喚多隻 3D 吉祥物並複製分身，自由調整大小與位置。'
    },
    {
      title: '相簿收藏與漫畫創作',
      text: '按下快門即可將美照存入冒險相簿，還能進入自訂劇情模式，把照片排進四格漫畫並寫下專屬台詞。'
    },
    {
      title: '📖 手排漫畫操作指南',
      instructions: [
        ['鎖定目標分鏡', '點擊想要編輯的「漫畫格」，接下來的操作都會套用在該格上。'],
        ['放入角色與圖片', '先選取漫畫格，再點擊圖片，該圖片就會自動放入指定的漫畫格中。'],
        ['調整對話框尖角', '點選對話框的尖角按鈕時，同樣會依據目前選取的漫畫格進行調整。']
      ]
    },
    {
      title: '✨ AI 奇幻編劇操作指南',
      instructions: [
        ['準備 API Key', '需先設定 API Key 才能啟動功能，可自行貼上金鑰，或點擊頁面上的「🔑 取得免費 API Key」按鈕前往申請。'],
        ['AI 專注編劇', '本功能由 AI 負責看圖撰寫劇情與對白，並不會額外重新生成圖片（畫面風格由內建濾鏡呈現）。'],
        ['圖片順序與分鏡', [
          { text: '依照你點擊選取照片的先後順序，會依序對應到 ' },
          { text: '左上（P1）➔ 右上（P2）➔ 左下（P3）➔ 右下（P4）', strong: true },
          { text: ' 四個漫畫格。' }
        ]],
        ['聊天框微調提醒', 'AI 生成後僅會自動配置初步的對話框位置，若需更精準避開人物或調整細節，還請使用「手排漫畫」功能進行人工微調，敬請見諒！']
      ]
    },
    {
      title: 'AI 生成漫畫',
      steps: [
        '1. 完成排版後，點擊「💾 存入本機」下載圖檔（或直接螢幕截圖）。',
        '2. 開啟 Google 首頁（登入帳號），在搜尋框直接貼上（Ctrl+V）圖片並切換至「AI 模式」。',
        '3. 用白話輸入簡單風格指令送出（例如「生成日系漫畫」），即可免費一鍵生成漫畫！'
      ]
    }
  ];
  function renderGuide() {
    var page = guidePages[guidePage];
    var guideText = document.querySelector('#guideText');
    var guideLeft = document.querySelector('.guideLeft');
    guideLeft.style.padding = '';
    guideText.style.fontSize = '';
    guideText.style.lineHeight = '';
    guideText.style.paddingBottom = '';
    document.querySelector('#guideTitle').textContent = page.title;
    while (guideText.firstChild) guideText.removeChild(guideText.firstChild);
    if (page.steps) {
      var steps = document.createElement('ul');
      guideText.style.paddingBottom = '0';
      steps.style.gap = '6px';
      if (window.innerWidth <= 700) {
        guideLeft.style.padding =
          window.innerHeight < 460 ? '12px 16px' : '16px';
        guideText.style.fontSize = window.innerHeight < 460 ? '11px' : '12px';
        guideText.style.lineHeight = '1.35';
        steps.style.paddingLeft = '16px';
      }
      page.steps.forEach(function(step) {
        var item = document.createElement('li');
        item.textContent = step;
        steps.appendChild(item);
      });
      guideText.appendChild(steps);
    } else if (page.instructions) {
      var list = document.createElement('ul');
      page.instructions.forEach(function(instruction) {
        var item = document.createElement('li');
        var label = document.createElement('strong');
        label.textContent = instruction[0] + '：';
        item.appendChild(label);
        if (Array.isArray(instruction[1])) {
          instruction[1].forEach(function(segment) {
            if (segment.strong) {
              var emphasized = document.createElement('strong');
              emphasized.textContent = segment.text;
              item.appendChild(emphasized);
            } else {
              item.appendChild(document.createTextNode(segment.text));
            }
          });
        } else {
          item.appendChild(document.createTextNode(instruction[1]));
        }
        list.appendChild(item);
      });
      guideText.appendChild(list);
    } else {
      guideText.textContent = page.text;
    }
    document.querySelector('#guideBadge').textContent = String(guidePage + 1);
    document.querySelector('#guidePageCount').textContent =
      '第 ' + (guidePage + 1) + ' / ' + guidePages.length + ' 頁';
    document.querySelector('#guidePrev').disabled = guidePage === 0;
    var nextButton = document.querySelector('#guideNext');
    nextButton.textContent =
      guidePage === guidePages.length - 1 ? '完成' : '下一頁 →';
    nextButton.setAttribute(
      'aria-label',
      guidePage === guidePages.length - 1 ? '完成指南' : '下一頁'
    );
  }
  function closeGuide() {
    var modal = document.querySelector('#guideModal');
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }
  document.querySelector('#guideButton').addEventListener('click', function() {
    guidePage = 0;
    renderGuide();
    var modal = document.querySelector('#guideModal');
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
  });
  document.querySelector('#closeGuide').addEventListener('click', closeGuide);
  document.querySelector('#guidePrev').addEventListener('click', function() {
    guidePage = Math.max(0, guidePage - 1);
    renderGuide();
  });
  document.querySelector('#guideNext').addEventListener('click', function() {
    if (guidePage === guidePages.length - 1) {
      closeGuide();
      return;
    }
    guidePage += 1;
    renderGuide();
  });
})();
