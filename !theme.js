(function () {
    var storage_key = 'gregg_theme';
    var media = window.matchMedia('(prefers-color-scheme: dark)');
    var applying = false;

    function read_preference() {
        try {
            var value = window.localStorage.getItem(storage_key);
            if (value === 'light' || value === 'dark' || value === 'system') {
                return value;
            }
        } catch (error) {}
        return 'system';
    }

    function resolved_theme(preference) {
        if (preference === 'light' || preference === 'dark') {
            return preference;
        }
        return media.matches ? 'dark' : 'light';
    }

    function parse_rgb(color) {
        if (!color || color === 'transparent') {
            return null;
        }
        var match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?\)/i);
        if (!match) {
            return null;
        }
        return {
            r: Number(match[1]),
            g: Number(match[2]),
            b: Number(match[3]),
            a: match[4] === undefined ? 1 : Number(match[4])
        };
    }

    function luminance(rgb) {
        return (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255;
    }

    function saturation(rgb) {
        var max = Math.max(rgb.r, rgb.g, rgb.b) / 255;
        var min = Math.min(rgb.r, rgb.g, rgb.b) / 255;
        if (max === 0) {
            return 0;
        }
        return (max - min) / max;
    }

    function is_theme_ui(element) {
        return !!(element && (element.id === 'theme_switcher' || (element.closest && element.closest('#theme_switcher'))));
    }

    function remember_style(element) {
        if (!element.hasAttribute('data-theme-orig-style')) {
            element.setAttribute('data-theme-orig-style', element.getAttribute('style') || '');
        }
    }

    function restore_styles() {
        document.querySelectorAll('[data-theme-orig-style]').forEach(function (element) {
            var original = element.getAttribute('data-theme-orig-style');
            if (original) {
                element.setAttribute('style', original);
            } else {
                element.removeAttribute('style');
            }
            element.removeAttribute('data-theme-orig-style');
            element.removeAttribute('data-theme-painted');
        });
        document.querySelectorAll('img[data-theme-invert]').forEach(function (image) {
            image.removeAttribute('data-theme-invert');
        });
    }

    function image_is_outline(image) {
        if (!image || !image.naturalWidth || !image.naturalHeight) {
            return false;
        }
        try {
            var width = Math.min(image.naturalWidth, 48);
            var height = Math.min(image.naturalHeight, 48);
            var canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            var context = canvas.getContext('2d');
            context.drawImage(image, 0, 0, width, height);
            var pixels = context.getImageData(0, 0, width, height).data;
            var opaque = 0;
            var monochrome = 0;
            var dark = 0;
            var light = 0;
            for (var index = 0; index < pixels.length; index += 4) {
                if (pixels[index + 3] < 30) {
                    continue;
                }
                opaque += 1;
                var red = pixels[index];
                var green = pixels[index + 1];
                var blue = pixels[index + 2];
                var high = Math.max(red, green, blue);
                var low = Math.min(red, green, blue);
                var average = (red + green + blue) / 3;
                if (high - low < 45) {
                    monochrome += 1;
                }
                if (average < 90) {
                    dark += 1;
                }
                if (average > 200) {
                    light += 1;
                }
            }
            if (!opaque) {
                return false;
            }
            return (monochrome / opaque) > 0.72 && (dark / opaque) > 0.015 && (light / opaque) < 0.35;
        } catch (error) {
            return false;
        }
    }

    function mark_outline_image(image) {
        if (!image || image.tagName !== 'IMG' || is_theme_ui(image)) {
            return;
        }
        if (!image.complete) {
            if (!image.getAttribute('data-theme-wait')) {
                image.setAttribute('data-theme-wait', '1');
                image.addEventListener('load', function () {
                    image.removeAttribute('data-theme-wait');
                    if (document.documentElement.getAttribute('data-theme') === 'dark') {
                        mark_outline_image(image);
                    }
                });
            }
            return;
        }
        if (image_is_outline(image)) {
            image.setAttribute('data-theme-invert', '1');
        } else {
            image.removeAttribute('data-theme-invert');
        }
    }

    function mark_outline_images(root) {
        var scope = root && root.querySelectorAll ? root : document;
        if (scope.nodeType === 1 && scope.tagName === 'IMG') {
            mark_outline_image(scope);
        }
        scope.querySelectorAll('img').forEach(mark_outline_image);
    }

    function paint_element(element) {
        if (!element || element.nodeType !== 1 || is_theme_ui(element)) {
            return;
        }
        var tag = element.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'LINK' || tag === 'IMG' || tag === 'SVG' || tag === 'CANVAS' || tag === 'BR' || tag === 'HR') {
            return;
        }
        var style = window.getComputedStyle(element);
        var background = parse_rgb(style.backgroundColor);
        var color = parse_rgb(style.color);
        var changed = false;

        if (background && background.a > 0.15 && luminance(background) > 0.72 && saturation(background) < 0.28) {
            remember_style(element);
            element.style.setProperty('background-color', '#1c1c1c', 'important');
            changed = true;
        }
        if (color && color.a > 0.15 && luminance(color) < 0.45) {
            var current_background = parse_rgb(window.getComputedStyle(element).backgroundColor);
            var parent_background = element.parentElement ? parse_rgb(window.getComputedStyle(element.parentElement).backgroundColor) : null;
            var surface = current_background && current_background.a > 0.15 ? current_background : parent_background;
            if (!surface || luminance(surface) < 0.45) {
                remember_style(element);
                element.style.setProperty('color', '#ececec', 'important');
                changed = true;
            }
        }
        if (changed) {
            element.setAttribute('data-theme-painted', '1');
        }
    }

    function paint_dark(root) {
        var scope = root && root.querySelectorAll ? root : document;
        if (scope.nodeType === 1) {
            paint_element(scope);
        }
        scope.querySelectorAll('*').forEach(paint_element);
    }

    function apply_theme(preference) {
        if (applying) {
            return;
        }
        applying = true;
        var resolved = resolved_theme(preference);
        document.documentElement.setAttribute('data-theme', resolved);
        document.documentElement.setAttribute('data-theme-preference', preference);
        if (document.body) {
            restore_styles();
            if (resolved === 'dark') {
                paint_dark(document);
                mark_outline_images(document);
            }
        }
        var select = document.getElementById('theme_select');
        if (select && select.value !== preference) {
            select.value = preference;
        }
        applying = false;
    }

    function save_preference(preference) {
        try {
            window.localStorage.setItem(storage_key, preference);
        } catch (error) {}
        apply_theme(preference);
    }

    function ensure_switcher() {
        if (!document.body || document.getElementById('theme_switcher')) {
            return;
        }
        var wrap = document.createElement('div');
        wrap.id = 'theme_switcher';
        wrap.innerHTML = '<label for="theme_select">Theme</label><select id="theme_select" aria-label="Theme"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select>';
        document.body.insertBefore(wrap, document.body.firstChild);
        var select = wrap.querySelector('#theme_select');
        select.value = read_preference();
        select.addEventListener('change', function () {
            save_preference(select.value);
        });
    }

    function start() {
        ensure_switcher();
        apply_theme(read_preference());
        if (window.MutationObserver && document.body) {
            var observer = new MutationObserver(function (mutations) {
                if (document.documentElement.getAttribute('data-theme') !== 'dark') {
                    return;
                }
                mutations.forEach(function (mutation) {
                    mutation.addedNodes.forEach(function (node) {
                        if (node.nodeType === 1) {
                            paint_dark(node);
                            mark_outline_images(node);
                        }
                    });
                });
            });
            observer.observe(document.body, { childList: true, subtree: true });
        }
    }

    apply_theme(read_preference());
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
    window.addEventListener('load', function () {
        apply_theme(read_preference());
    });
    if (media.addEventListener) {
        media.addEventListener('change', function () {
            if (read_preference() === 'system') {
                apply_theme('system');
            }
        });
    } else if (media.addListener) {
        media.addListener(function () {
            if (read_preference() === 'system') {
                apply_theme('system');
            }
        });
    }
})();
