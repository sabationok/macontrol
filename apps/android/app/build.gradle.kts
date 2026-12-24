plugins {
    alias(libs.plugins.android.application)
}

android {
    namespace = "dev.vitalii.macontrol.android"
    // android-36.1 is the only platform installed; the build must not download another.
    compileSdk {
        version = release(36) {
            minorApiLevel = 1
        }
    }
    buildToolsVersion = "37.0.0"

    defaultConfig {
        applicationId = "dev.vitalii.macontrol.android"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".dev"
            resValue("string", "app_name", "MaControl (Android Dev)")
        }
        release {
            resValue("string", "app_name", "MaControl (Android)")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    // Library translations are not needed; the app's own strings are Ukrainian (default).
    androidResources {
        localeFilters += "en"
    }

    buildFeatures {
        buildConfig = true
        resValues = true
    }

    lint {
        abortOnError = true
        checkDependencies = false
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.appcompat)
    implementation(libs.androidx.activity.ktx)
    implementation(libs.androidx.webkit)
    implementation(libs.material)

    testImplementation(libs.junit)
    // org.json ships with Android but is stubbed on the JVM; the real one lets the parsers run in unit tests.
    testImplementation(libs.org.json)
}
