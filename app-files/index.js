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
      if (window.marzipanoViewer && typeof window.marzipanoViewer.resize === 'function') {
        window.marzipanoViewer.resize();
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
  var openButton = document.querySelector('#openCameraButton');
  var closeButton = document.querySelector('#closeCameraButton');
  var foregroundCanvas = document.querySelector('#foregroundCanvas');
  var mascotCanvas = document.querySelector('#mascotCanvas');
  var personImage = document.querySelector('#personImage');
  var personUpload = document.querySelector('#personUpload');
  var removalStatus = document.querySelector('#removalStatus');
  var shutterButton = document.querySelector('#shutterButton');
  var compositeCanvas = document.querySelector('#compositeCanvas');
  var photoGrid = document.querySelector('#photoGrid');
  var modeFull = document.querySelector('#modeFull');
  var modeHalf = document.querySelector('#modeHalf');
  var personState = { x: 0, y: 0, scale: .25 };
  var personSizeInput = document.querySelector('#personSize');
  var mascotSizeInput = document.querySelector('#mascotSize');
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
  var mascotInstances = [];
  var selectedMascot = null;

  personSizeInput.addEventListener('input', function () {
    personState.scale = Number(personSizeInput.value);
    applyPersonTransform();
  });
  mascotSizeInput.addEventListener('input', function () {
    mascotScale = Number(mascotSizeInput.value);
    if (selectedMascot) {
      selectedMascot.scale = mascotScale;
      updateMascotObject(selectedMascot);
    }
  });

  var apiKeyInput = document.querySelector('#apiKeyInput');
  var demoModeToggle = document.querySelector('#demoModeToggle');
  var savedKey = '';
  try {
    savedKey = window.localStorage.getItem('app_api_key') || '';
  } catch (error) {}
  apiKeyInput.value = savedKey;
  demoModeToggle.checked = savedKey === '';

  function saveApiSettings() {
    var key = apiKeyInput.value.trim();
    try {
      if (key) window.localStorage.setItem('app_api_key', key);
      else window.localStorage.removeItem('app_api_key');
    } catch (error) {}
    demoModeToggle.checked = key === '' || demoModeToggle.checked;
  }

  apiKeyInput.addEventListener('input', function () {
    demoModeToggle.checked = apiKeyInput.value.trim() === '';
    saveApiSettings();
  });
  demoModeToggle.addEventListener('change', function () {
    if (!demoModeToggle.checked && apiKeyInput.value.trim() === '') {
      demoModeToggle.checked = true;
      showCustomAlert('請先輸入 API Key，否則請保留 Demo 體驗模式。');
    }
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

  settingsGear.addEventListener('click', function (event) {
    event.stopPropagation();
    apiModePanel.classList.toggle('open');
  });
  document.addEventListener('click', function (event) {
    if (!apiModePanel.contains(event.target) && event.target !== settingsGear) {
      apiModePanel.classList.remove('open');
    }
  });

  function enterScene(index) {
    showGamePage('experience');
    if (typeof window.switchToMarzipanoScene === 'function') {
      window.switchToMarzipanoScene(index);
    }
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

  var apiPanelToggle = document.querySelector('#apiPanelToggle');
  var apiModePanel = document.querySelector('#apiModePanel');
  apiPanelToggle.addEventListener('click', function () {
    var collapsed = apiModePanel.classList.toggle('collapsed');
    apiPanelToggle.textContent = collapsed ? '›' : '‹';
  });

  mascotCanvas.style.display = 'none';
  var propsDrawer = document.querySelector('#propsDrawer');
  var openPropsDrawer = document.querySelector('#openPropsDrawer');
  var closePropsDrawer = document.querySelector('#closePropsDrawer');
  openPropsDrawer.addEventListener('click', function () {
    propsDrawer.classList.toggle('open');
    propsDrawer.setAttribute('aria-hidden',
      propsDrawer.classList.contains('open') ? 'false' : 'true');
  });
  closePropsDrawer.addEventListener('click', function () {
    propsDrawer.classList.remove('open');
    propsDrawer.setAttribute('aria-hidden', 'true');
  });

  var propsDragHandle = document.querySelector('#propsDragHandle');
  var propsDragging = false;
  var propsOffsetX = 0;
  var propsOffsetY = 0;
  propsDragHandle.addEventListener('pointerdown', function(event) {
    propsDragging = true;
    propsOffsetX = event.clientX - propsDrawer.getBoundingClientRect().left;
    propsOffsetY = event.clientY - propsDrawer.getBoundingClientRect().top;
  });
  window.addEventListener('pointermove', function(event) {
    if (!propsDragging) return;
    var rect = propsDrawer.getBoundingClientRect();
    var left = Math.max(8, Math.min(window.innerWidth - rect.width - 8,
      event.clientX - propsOffsetX));
    var top = Math.max(8, Math.min(window.innerHeight - rect.height - 8,
      event.clientY - propsOffsetY));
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

  function resetCameraProps() {
    personImage.classList.remove('visible');
    personImage.removeAttribute('src');
    personState = { x: 0, y: 0, scale: .25 };
    personSizeInput.value = '0.25';
    mascotSizeInput.value = '0.25';
    mascotScale = .25;
    removalStatus.textContent = '';
    propsDrawer.classList.remove('open');
    propsDrawer.setAttribute('aria-hidden', 'true');
    clearMascots();
    mascotCanvas.removeEventListener('pointerdown', mascotPointerDown);
    window.removeEventListener('pointermove', mascotPointerMove);
    window.removeEventListener('pointerup', mascotPointerUp);
    personDragging = false;
    personImage.removeEventListener('pointerdown', personPointerDown);
    window.removeEventListener('pointermove', personPointerMove);
    window.removeEventListener('pointerup', personPointerUp);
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
    mascotCanvas.addEventListener('pointerdown', mascotPointerDown);
    window.addEventListener('pointermove', mascotPointerMove);
    window.addEventListener('pointerup', mascotPointerUp);
    personImage.addEventListener('pointerdown', personPointerDown);
    window.addEventListener('pointermove', personPointerMove);
    window.addEventListener('pointerup', personPointerUp);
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
    var stageRect = document.querySelector('#cameraStage').getBoundingClientRect();
    var toolbar = document.querySelector('#cameraToolbar');
    toolbar.style.bottom = '18px';
    closeButton.style.left = Math.max(8, stageRect.right - closeButton.offsetWidth - 12) + 'px';
    closeButton.style.top = Math.max(8, stageRect.top + 12) + 'px';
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
    ctx.font = '700 ' + Math.max(16, rect.height * .28) + 'px sans-serif';
    ctx.fillText('📍', 18, rect.height * .56);
    ctx.fillStyle = '#1f2937';
    ctx.font = '700 ' + Math.max(13, Math.min(22, rect.height * .21)) + 'px sans-serif';
    var nameX = 48;
    var maxNameWidth = rect.width * .68;
    var compactName = sceneName;
    while (ctx.measureText(compactName).width > maxNameWidth && compactName.length > 2) {
      compactName = compactName.slice(0, -2) + '…';
    }
    ctx.fillText(compactName, nameX, rect.height * .48);
    ctx.fillStyle = '#64748b';
    ctx.font = '500 ' + Math.max(12, Math.min(18, rect.height * .15)) + 'px sans-serif';
    ctx.fillText(dateText, nameX, rect.height * .78);

    ctx.save();
    ctx.translate(rect.width - Math.min(78, rect.height * .72), rect.height * .5);
    ctx.rotate(-.12);
    ctx.strokeStyle = '#ff6b35';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(30, rect.height * .28), 0, Math.PI * 2);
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
      mascotVisibleNow = true;
      mascotCanvas.style.display = 'block';
      renderMascotLoop();
    } catch (error) {
      mascotCanvas.dataset.ready = 'false';
      console.error('Three.js 吉祥物初始化失敗:', error);
      mascotVisibleNow = false;
    }
  }

  function renderMascotLoop() {
    if (!mascotRenderer || !mascotScene || !mascotCamera) return;
    mascotRenderer.render(mascotScene, mascotCamera);
    if (mascotVisibleNow) requestAnimationFrame(renderMascotLoop);
  }

  function clampMascotPosition(instance) {
    if (!instance) return;
    instance.x = Math.max(.02, Math.min(.98, instance.x));
    instance.y = Math.max(.02, Math.min(.98, instance.y));
  }

  function updateMascotObject(instance) {
    if (!instance || !instance.object) return;
    var THREE = mascotCanvas._three && mascotCanvas._three.THREE;
    if (!THREE) return;
    instance.object.position.set((instance.x - .5) * 4, (.5 - instance.y) * 3, 0);
    instance.object.scale.setScalar(instance.scale);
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
    selectedMascot = instance;
  }

  async function addMascot(name) {
    await initMascot();
    if (!mascotCanvas._three) return;
    var THREE = mascotCanvas._three.THREE;
    var GLTFLoader = mascotCanvas._three.GLTFLoader;
    var instance = {
      name: name,
      x: .72 + mascotInstances.length * .04,
      y: .62,
      scale: Number(mascotSizeInput.value),
      object: null
    };
    clampMascotPosition(instance);
    var fileName = name === '香菸軍'
      ? '香菸軍.glb'
      : name === '海綿寶寶'
        ? '海綿寶寶.glb'
        : '班森.blender.glb';
    try {
      var gltf = await new GLTFLoader().loadAsync(fileName);
      instance.object = gltf.scene;
    } catch (error) {
      instance.object = createFallbackMascot(name);
      console.warn('吉祥物模型載入失敗，使用幾何備援:', error);
    }
    prepareMascotGroup(instance.object);
    mascotInstances.push(instance);
    setSelectedMascot(instance);
    mascotScene.add(instance.object);
    updateMascotObject(instance);
    mascotVisibleNow = true;
    mascotCanvas.style.display = 'block';
  }

  function copySelectedMascot() {
    if (!selectedMascot || !selectedMascot.object) return;
    var copy = {
      name: selectedMascot.name,
      x: Math.min(.92, selectedMascot.x + .08),
      y: Math.min(.92, selectedMascot.y + .04),
      scale: selectedMascot.scale,
      object: selectedMascot.object.clone(true)
    };
    prepareMascotGroup(copy.object);
    clampMascotPosition(copy);
    mascotInstances.push(copy);
    setSelectedMascot(copy);
    mascotScene.add(copy.object);
    updateMascotObject(copy);
  }

  function clearMascots() {
    mascotInstances.forEach(function(instance) {
      if (mascotScene && instance.object) mascotScene.remove(instance.object);
    });
    mascotInstances = [];
    selectedMascot = null;
    mascotVisibleNow = mascotInstances.length > 0;
    mascotCanvas.style.display = 'none';
  }

  var mascotDraggingInstance = null;
  var mascotLastPointer = null;
  function mascotPointerDown(event) {
    if (!mascotVisibleNow || !mascotInstances.length) return;
    if (personImage.classList.contains('visible')) {
      var personRect = personImage.getBoundingClientRect();
      if (event.clientX >= personRect.left && event.clientX <= personRect.right &&
          event.clientY >= personRect.top && event.clientY <= personRect.bottom) {
        return;
      }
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
      mascotDraggingInstance = hitInstance;
      setSelectedMascot(hitInstance);
      mascotLastPointer = { x: pointerX, y: pointerY };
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

  personUpload.addEventListener('change', async function () {
    var file = personUpload.files && personUpload.files[0];
    if (!file) return;
    removalStatus.textContent = '人像分割中…';
    try {
      var resizedCanvas = await resizePhoto(file);
      var transparentBlob = await removePersonBackground(resizedCanvas);
      personImage.src = URL.createObjectURL(transparentBlob);
      personImage.classList.add('visible');
      personState = { x: 0, y: 0, scale: .25 };
      personSizeInput.value = '0.25';
      applyPersonTransform();
      removalStatus.textContent = '去背完成';
    } catch (error) {
      var message = error && error.message ? error.message : '去背失敗';
      personImage.classList.remove('visible');
      personImage.removeAttribute('src');
      removalStatus.textContent = '去背失敗';
      showCustomAlert('人像去背未完成（' + message + '）。本次合成將不包含人物圖層。');
      console.error(error);
    }
  });

  function applyPersonTransform() {
    var frameRect = document.querySelector('#cameraStage').getBoundingClientRect();
    var imageWidth = 260 * personState.scale;
    var naturalRatio = personImage.naturalHeight && personImage.naturalWidth
      ? personImage.naturalHeight / personImage.naturalWidth
      : .75;
    var imageHeight = Math.min(frameRect.height * .8, imageWidth * naturalRatio);
    var xLimit = Math.max(0, (frameRect.width - imageWidth) / 2);
    var bottomLimit = Math.max(0, frameRect.height - imageHeight - 20);
    personState.x = Math.max(-xLimit, Math.min(xLimit, personState.x));
    personState.y = Math.max(-bottomLimit, Math.min(bottomLimit, personState.y));
    personImage.style.left = 'calc(50% + ' + personState.x + 'px)';
    personImage.style.bottom = (20 + personState.y) + 'px';
    personImage.style.transform = 'translateX(-50%) scale(' + personState.scale + ')';
  }

  var personDragging = false;
  var personLastX = 0;
  var personLastY = 0;
  function personPointerDown(event) {
    personDragging = true;
    personLastX = event.clientX;
    personLastY = event.clientY;
  }
  function personPointerMove(event) {
    if (!personDragging) return;
    personState.x += event.clientX - personLastX;
    personState.y -= event.clientY - personLastY;
    personLastX = event.clientX;
    personLastY = event.clientY;
    applyPersonTransform();
  }
  function personPointerUp() { personDragging = false; }
  personImage.addEventListener('pointerdown', personPointerDown);
  window.addEventListener('pointermove', personPointerMove);
  window.addEventListener('pointerup', personPointerUp);
  personImage.addEventListener('wheel', function (event) {
    event.preventDefault();
    personState.scale = Math.max(.3, Math.min(2.5, personState.scale - event.deltaY * .001));
    personSizeInput.value = personState.scale.toFixed(2);
    applyPersonTransform();
  });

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

    if (personImage.classList.contains('visible') &&
        personImage.naturalWidth > 0 &&
        personImage.naturalHeight > 0 &&
        personImage.complete) {
      try {
        var person = await loadCompositeImage(personImage.src);
        var sx = width / frameRect.width;
        var sy = height / frameRect.height;
        var rect = personImage.getBoundingClientRect();
        ctx.drawImage(person,
          (rect.left - frameRect.left) * sx,
          (rect.top - frameRect.top) * sy,
          rect.width * sx,
          rect.height * sy);
      } catch (error) {
        console.error(error);
      }
    }

    if (mascotVisibleNow) {
      if (mascotCanvas.width > 0 && mascotCanvas.height > 0) {
        ctx.drawImage(mascotCanvas, 0, 0, width, height);
      }
    }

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
        var removed = [];
        try {
          removed = JSON.parse(localStorage.getItem('removedComicIds') || '[]');
        } catch (error) {}
        removed.push(String(item.photo_id));
        localStorage.setItem('removedComicIds', JSON.stringify(removed));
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
  function initComicWorkshop() {
    if (comicPage) return;
    comicPage = document.querySelector('#comicPage');
    fetch('/api/photos').then(function(response) {
      return response.json();
    }).then(function(photos) {
      comicLibraryGrid.innerHTML = '';
      var aiSelection = document.querySelector('#aiPhotoSelection');
      aiSelection.innerHTML = '';
      photos.forEach(function(photo) {
        var image = document.createElement('img');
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
          });
        comicLibraryGrid.appendChild(image);
        var option = document.createElement('option');
        option.value = photo.image_path;
        option.textContent = '打卡照片 ' + photo.photo_id;
        aiSelection.appendChild(option);
      });
    }).catch(function() {});

    for (var i = 0; i < 4; i++) {
      var cell = document.createElement('div');
      cell.className = 'comicCell';
      cell.dataset.index = String(i);
      cell.addEventListener('click', function() {
        selectedComicCell = this;
        comicPage.querySelectorAll('.comicCell').forEach(function(item) {
          item.classList.remove('selected');
        });
        this.classList.add('selected');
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
        this.style.backgroundImage = 'url("' + event.dataTransfer.getData('text/plain') + '")';
      });
      var bubble = document.createElement('div');
      bubble.className = 'comicBubble';
      bubble.innerHTML = '<textarea aria-label="漫畫對話框內容">在這裡輸入台詞</textarea>';
      makeBubbleDraggable(bubble);
      cell.appendChild(bubble);
      comicPage.appendChild(cell);
    }
  }

  function makeBubbleDraggable(element) {
    var input = element.querySelector('textarea');
    var container = element.parentElement;
    var state = element.comicBubbleState = {
      x: 12,
      y: 12,
      width: 120,
      height: 40,
      text: input ? input.value : ''
    };
    var visualLeft = container ? container.clientWidth / 2 - state.width / 2 : state.x;
    var visualTop = container ? container.clientHeight / 2 - state.height / 2 : state.y;
    state.x = visualLeft;
    state.y = visualTop;
    element.style.left = state.x + 'px';
    element.style.top = state.y + 'px';
    element.style.width = state.width + 'px';
    element.style.height = state.height + 'px';
    element.style.transform = 'none';

    if (input) {
      input.addEventListener('input', function() {
        state.text = input.value;
        input.style.height = 'auto';
        input.style.height = Math.max(24, input.scrollHeight) + 'px';
      });
    }
    var dragging = false;
    var resizing = false;
    var lastX = 0;
    var lastY = 0;
    var startWidth = 0;
    var startHeight = 0;
    element.addEventListener('pointerdown', function(event) {
      if (event.target.tagName === 'TEXTAREA') return;
      var rect = element.getBoundingClientRect();
      var handleSize = 18;
      if (event.clientX >= rect.right - handleSize &&
          event.clientY >= rect.bottom - handleSize) {
        event.stopPropagation();
        resizing = true;
        startWidth = rect.width;
        startHeight = rect.height;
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
        var parentRect = container.getBoundingClientRect();
        var lockedLeft = element.offsetLeft;
        var lockedTop = element.offsetTop;
        var newWidth = Math.max(80, startWidth + event.clientX - lastX);
        var newHeight = Math.max(40, startHeight + event.clientY - lastY);
        newWidth = Math.min(newWidth, parentRect.width - lockedLeft);
        newHeight = Math.min(newHeight, parentRect.height - lockedTop);
        element.style.width = newWidth + 'px';
        element.style.height = newHeight + 'px';
        element.style.left = lockedLeft + 'px';
        element.style.top = lockedTop + 'px';
        state.width = element.offsetWidth;
        state.height = element.offsetHeight;
        state.x = lockedLeft;
        state.y = lockedTop;
        return;
      }
      if (!dragging) return;
      state.x += event.clientX - lastX;
      state.y += event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      var parentRect = element.parentElement.getBoundingClientRect();
      var rect = element.getBoundingClientRect();
      state.x = Math.max(0, Math.min(parentRect.width - rect.width, state.x));
      state.y = Math.max(0, Math.min(parentRect.height - rect.height, state.y));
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
      });
      observer.observe(element);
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
    });
  });

  var aiDemo = false;
  function updateAILock() {
    var key = apiKeyInput.value.trim();
    var unlocked = aiDemo || key !== '';
    document.querySelector('#aiLock').style.display = unlocked ? 'none' : 'block';
    document.querySelector('.aiControls').classList.toggle('unlocked', unlocked);
  }
  document.querySelector('#aiDemoButton').addEventListener('click', function() {
    aiDemo = true;
    updateAILock();
  });

  async function generateAIComic() {
    var theme = document.querySelector('#aiTheme').value.trim() || '奇幻旅遊冒險';
    var key = apiKeyInput.value.trim();
    var selectedPhotos = Array.prototype.slice.call(
      document.querySelector('#aiPhotoSelection').selectedOptions
    );
    if (selectedPhotos.length < 3 || selectedPhotos.length > 4) {
      showCustomAlert('請選擇 3 到 4 張打卡照片。');
      return;
    }
    var lines = [
      '勇者踏入了「奇幻打卡之旅」！',
      '神秘景點中藏著一張傳說地圖。',
      '夥伴們一起解開旅程的謎題。',
      '這一天，成為最閃亮的冒險回憶！'
    ];
    if (key) {
      try {
        var response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + key
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            messages: [{
              role: 'user',
              content: '請根據已選的 ' + selectedPhotos.length +
                ' 張打卡照片與主題「' + theme +
                '」寫成四格有趣且連貫的繁體中文漫畫台詞，只回傳四行。'
            }],
            temperature: 0.8
          })
        });
        if (response.ok) {
          var data = await response.json();
          var text = data.choices[0].message.content;
          lines = text.split(/\n+/).map(function(line) {
            return line.replace(/^\d+[.、]\s*/, '').trim();
          }).filter(Boolean).slice(0, 4);
        }
      } catch (error) {}
    }
    document.querySelectorAll('.comicBubble textarea, .comicBubble input').forEach(function(input, index) {
      input.value = lines[index] || lines[lines.length - 1];
      var bubble = input.closest('.comicBubble');
      if (bubble && bubble.comicBubbleState) {
        bubble.comicBubbleState.text = input.value;
      }
    });
  }
  document.querySelector('#generateComicAI').addEventListener('click', generateAIComic);

  function drawWrappedText(context, text, x, y, maxWidth, lineHeight) {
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
    lines.forEach(function(line, index) {
      context.fillText(line, x, y + index * lineHeight);
    });
  }

  async function exportComic(download) {
    if (!comicPage) return;
    var canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 960;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f6edcf';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    var cells = Array.prototype.slice.call(comicPage.querySelectorAll('.comicCell'));
    var cellWidth = 600;
    var cellHeight = 430;
    for (var i = 0; i < 4; i++) {
      var col = i % 2;
      var row = Math.floor(i / 2);
      var x = 32 + col * 624;
      var y = 32 + row * 454;
      ctx.fillStyle = '#fff';
      ctx.fillRect(x, y, cellWidth, cellHeight);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 12;
      ctx.strokeRect(x, y, cellWidth, cellHeight);
      var cell = cells[i];
      var background = cell.style.backgroundImage;
      if (background) {
        var match = background.match(/^url\(["']?(.*?)["']?\)$/);
        if (match) {
          var image = await loadCompositeImage(match[1]);
          ctx.save();
          ctx.beginPath();
          ctx.rect(x + 6, y + 6, cellWidth - 12, cellHeight - 12);
          ctx.clip();
          ctx.translate(x + 6, y + 6);
          drawCoverImage(ctx, image, cellWidth - 12, cellHeight - 12);
          ctx.translate(-(x + 6), -(y + 6));
          ctx.restore();
        }
      }
      var bubble = cell.querySelector('.comicBubble');
      var input = bubble.querySelector('textarea, input');
      var bubbleState = bubble.comicBubbleState || {
        x: bubble.offsetLeft,
        y: bubble.offsetTop,
        width: bubble.offsetWidth,
        height: bubble.offsetHeight,
        text: input.value
      };
      bubbleState.x = bubble.offsetLeft;
      bubbleState.y = bubble.offsetTop;
      bubbleState.width = bubble.offsetWidth;
      bubbleState.height = bubble.offsetHeight;
      bubbleState.text = input.value;
      var cellRect = cell.getBoundingClientRect();
      var scaleX = cellWidth / Math.max(1, cellRect.width);
      var scaleY = cellHeight / Math.max(1, cellRect.height);
      var bubbleX = bubbleState.x * scaleX;
      var bubbleY = bubbleState.y * scaleY;
      var bubbleWidth = bubble.offsetWidth * scaleX;
      var bubbleHeight = bubble.offsetHeight * scaleY;
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(x + bubbleX, y + bubbleY, bubbleWidth, bubbleHeight, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 26px sans-serif';
      drawWrappedText(
        ctx,
        bubbleState.text,
        x + bubbleX + 18,
        y + bubbleY + 32,
        Math.max(40, bubbleWidth - 36),
        34
      );
    }
    var dataUrl = canvas.toDataURL('image/png');
    if (download !== false) {
      var link = document.createElement('a');
      link.href = dataUrl;
      link.download = 'fantasy-comic-' + Date.now() + '.png';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
    var response = await fetch('/api/comic/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: dataUrl, title: '奇幻漫畫' })
    });
    if (!response.ok) throw new Error('漫畫儲存失敗');
    if (download !== false) {
      showCustomAlert('漫畫已匯出並存入歷史冒險！');
    } else {
      showCustomAlert('漫畫已成功儲存進歷史冒險！');
    }
  }
  document.querySelector('#exportComic').addEventListener('click', function() {
    exportComic(true).catch(function(error) {
      showCustomAlert(error.message);
    });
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
    });
  });
  document.querySelector('#resetComicBubbles').addEventListener('click', async function() {
    var confirmed = await showCustomConfirm('確定將所有聊天框恢復預設位置與文字嗎？');
    if (!confirmed) return;
    comicPage.querySelectorAll('.comicBubble').forEach(function(bubble) {
      var input = bubble.querySelector('textarea, input');
      var state = bubble.comicBubbleState;
      if (state) {
        state.x = 12;
        state.y = 12;
        state.width = 120;
        state.height = 40;
        state.text = '';
      }
      bubble.style.left = '12px';
      bubble.style.top = '12px';
      bubble.style.width = '120px';
      bubble.style.height = '40px';
      bubble.style.transform = 'none';
      if (input) {
        input.value = '';
        input.style.height = '24px';
      }
    });
  });

  var guidePage = 0;
  var guidePages = [
    ['選景與 360 漫遊', '點擊開始冒險挑選想去的景點，拖曳畫面即可 360 度環顧四周，尋找最棒的打卡角度。'],
    ['去背合拍與吉祥物', '開啟相機後上傳個人照片即可自動去背，還能召喚多隻 3D 吉祥物並複製分身，自由調整大小與位置。'],
    ['相簿收藏與漫畫創作', '按下快門即可將美照存入冒險相簿，還能進入自訂劇情模式，把照片排進四格漫畫並寫下專屬台詞。']
  ];
  function renderGuide() {
    document.querySelector('#guideTitle').textContent = guidePages[guidePage][0];
    document.querySelector('#guideText').textContent = guidePages[guidePage][1];
    document.querySelector('#guideBadge').textContent = String(guidePage + 1);
    document.querySelector('#guidePageCount').textContent = '第 ' + (guidePage + 1) + ' / 3 頁';
  }
  document.querySelector('#guideButton').addEventListener('click', function() {
    guidePage = 0;
    renderGuide();
    document.querySelector('#guideModal').classList.add('open');
  });
  document.querySelector('#closeGuide').addEventListener('click', function() {
    document.querySelector('#guideModal').classList.remove('open');
  });
  document.querySelector('#guidePrev').addEventListener('click', function() {
    guidePage = (guidePage + guidePages.length - 1) % guidePages.length;
    renderGuide();
  });
  document.querySelector('#guideNext').addEventListener('click', function() {
    guidePage = (guidePage + 1) % guidePages.length;
    renderGuide();
  });
})();
